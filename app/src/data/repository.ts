import { openDB, type IDBPDatabase } from 'idb';
import type { ChangeSet } from '../core/changes';
import { filesIn } from '../core/tree';
import type { Material, Tree } from '../core/types';

/** Своє в цьому браузері, приклад або номер спільного дерева на сервері. */
export type Slot = 'own' | 'example' | (string & {});
export const isLocal = (s: Slot) => s === 'own' || s === 'example';
/** Що можна в цьому дереві: змінювати його; впускати людей; керувати правами й назвою. */
export interface Can { edit: boolean; host: boolean; own: boolean }
const ALL: Can = { edit: true, host: false, own: true };
/** Скільки людей просять доступ і хто останній. */
export interface Asks { n: number; name: string | null }
/** Версія дерева й хто з рідних записав її, якщо не ми. */
export interface Head { seq: number; by: string | null; asks?: Asks | null }
export interface Saved { tree: Tree; undo: ChangeSet[]; redo: ChangeSet[]; seq: number }
export class StaleError extends Error { constructor(public current: Saved) { super('stale'); this.name = 'StaleError'; } }

/** AD-7: екрани знають лише цей інтерфейс. Серверне сховище пройде ті самі тести. */
export interface TreeRepository {
  readonly durable: boolean;
  load(slot: Slot): Promise<Saved | undefined>;
  /** Записує, лише якщо в сховищі та сама версія, яку ми читали; повертає нову. changes — що саме змінилося. */
  save(slot: Slot, s: Saved, changes?: ChangeSet[]): Promise<number>;
  /** Чи не записав хтось новішого. Є лише в спільного дерева. */
  head?(slot: Slot): Promise<Head | null>;
  /** Права в спільному дереві; відомі після load і оновлюються з head. Без цього можна все. */
  can?(slot: Slot): Can;
  /** Стирає дерево разом із його знімками, крім тих, які потрібні іншому дереву. */
  remove(slot: Slot): Promise<void>;
  /** slot потрібен спільним деревам: у кожного своя тека знімків. */
  putFile(key: string, b: Blob, slot?: Slot): Promise<void>;
  getFile(key: string, slot?: Slot): Promise<Blob | undefined>;
  dropFiles(keys: string[], slot?: Slot): Promise<void>;
}

/** Знімки дерева, зокрема ті, які ще можна повернути з історії змін. */
export function filesOf(s?: Pick<Saved, 'tree' | 'undo' | 'redo'>): Set<string> {
  const rows = [...Object.values(s?.tree.materials ?? {}), ...[...(s?.undo ?? []), ...(s?.redo ?? [])].flatMap((c) => c.ops).filter((o) => o.table === 'materials').flatMap((o) => [o.before, o.after] as (Material | undefined)[])];
  return new Set(rows.flatMap(filesIn));
}
export const canIn = (r: TreeRepository, s: Slot): Can => r.can?.(s) ?? ALL;
const other = (s: Slot): Slot => (s === 'own' ? 'example' : 'own');

export class MemoryRepository implements TreeRepository {
  readonly durable = false;
  private trees = new Map<Slot, Saved>();
  private files = new Map<string, Blob>();
  async load(slot: Slot) { return this.trees.get(slot); }
  async save(slot: Slot, s: Saved) {
    const cur = this.trees.get(slot);
    if (cur && cur.seq !== s.seq) throw new StaleError(cur);
    this.trees.set(slot, { ...s, seq: s.seq + 1 });
    return s.seq + 1;
  }
  async remove(slot: Slot) {
    const keep = filesOf(this.trees.get(other(slot)));
    for (const k of filesOf(this.trees.get(slot))) if (!keep.has(k)) this.files.delete(k);
    this.trees.delete(slot);
  }
  async putFile(key: string, b: Blob) { this.files.set(key, b); }
  async getFile(key: string) { return this.files.get(key); }
  async dropFiles(keys: string[]) { for (const k of keys) this.files.delete(k); }
}

export class BrowserRepository implements TreeRepository {
  readonly durable = true;
  private constructor(private db: IDBPDatabase) {}
  static async open(name = 'rodovid'): Promise<BrowserRepository> {
    const db = await openDB(name, 1, { upgrade(d) { d.createObjectStore('trees'); d.createObjectStore('files'); } });
    return new BrowserRepository(db);
  }
  load(slot: Slot) { return this.db.get('trees', slot) as Promise<Saved | undefined>; }
  async save(slot: Slot, s: Saved) {
    const tx = this.db.transaction('trees', 'readwrite');
    tx.done.catch(() => {}); // про невдалий запис каже сам put
    const cur = (await tx.store.get(slot)) as Saved | undefined;
    if (cur && cur.seq !== s.seq) { await tx.done; throw new StaleError(cur); }
    await tx.store.put({ ...s, seq: s.seq + 1 }, slot);
    await tx.done;
    return s.seq + 1;
  }
  async remove(slot: Slot) {
    const tx = this.db.transaction(['trees', 'files'], 'readwrite'), trees = tx.objectStore('trees');
    const [gone, twin] = (await Promise.all([trees.get(slot), trees.get(other(slot))])) as (Saved | undefined)[], keep = filesOf(twin);
    const files = [...filesOf(gone)].filter((k) => !keep.has(k));
    await Promise.all([trees.delete(slot), ...files.map((k) => tx.objectStore('files').delete(k)), tx.done]);
  }
  async putFile(key: string, b: Blob) { await this.db.put('files', b, key); }
  getFile(key: string) { return this.db.get('files', key) as Promise<Blob | undefined>; }
  async dropFiles(keys: string[]) { const tx = this.db.transaction('files', 'readwrite'); await Promise.all(keys.map((k) => tx.store.delete(k))); await tx.done; }
}

/** Дерева браузера й спільні за одним інтерфейсом (AD-7). */
export class SplitRepository implements TreeRepository {
  constructor(private here: TreeRepository, private there: TreeRepository) {}
  get durable() { return this.here.durable; }
  private at = (s: Slot = 'own') => (isLocal(s) ? this.here : this.there);
  load(s: Slot) { return this.at(s).load(s); }
  save(s: Slot, x: Saved, c?: ChangeSet[]) { return this.at(s).save(s, x, c); }
  async head(s: Slot) { return (await this.at(s).head?.(s)) ?? null; }
  can(s: Slot) { return canIn(this.at(s), s); }
  remove(s: Slot) { return this.at(s).remove(s); }
  putFile(k: string, b: Blob, s?: Slot) { return this.at(s).putFile(k, b, s); }
  getFile(k: string, s?: Slot) { return this.at(s).getFile(k, s); }
  dropFiles(k: string[], s?: Slot) { return this.at(s).dropFiles(k, s); }
}

/** Сховище браузера, а якщо воно заборонене чи мовчить — пам'ять (S-1). */
export async function openRepository(name = 'rodovid'): Promise<TreeRepository> {
  try {
    const open = BrowserRepository.open(name);
    open.catch(() => {});
    return await Promise.race([open, new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), 2500))]);
  } catch { return new MemoryRepository(); }
}
