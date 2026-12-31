import { useSyncExternalStore } from 'react';
import { applyChangeSet, ConflictError, invert, type ChangeSet } from '../core/changes';
import { broken } from '../core/checks';
import { kinship, type Kinship } from '../core/kinship';
import { hasLoop, indexTree, type Index } from '../core/tree';
import type { Id, Tree } from '../core/types';
import { canIn, filesOf, isLocal, openRepository, StaleError, type Asks, type Can, type Saved, type Slot, type TreeRepository } from './repository';
import { BadTree, readTree } from './schema';

const KEEP = 100;

export interface Open { slot: Slot; tree: Tree; ix: Index; kin: Kinship; can: Can;
  /** Від кого побудовано дерево на екрані й де на ньому кого видно. Звичайно це «Ви», тоді at і kin — те саме. */
  root: Id; at: Kinship; undo: ChangeSet[]; redo: ChangeSet[] }
export interface State {
  ready: boolean;
  durable: boolean;
  /** Чи є вже своє дерево, щоб запропонувати «Продовжити». */
  own: { title: string; people: number } | null;
  open: Open | null;
  failed: boolean;
  /** Зростає, коли дерево змінила інша вкладка або рідні; by — хто саме. */
  outside: number;
  by: string | null;
  /** Хто просить доступ. Знає лише той, хто впускає. */
  asks: Asks | null;
  /** Мої зміни, які не лягли поверх зробленого в іншій вкладці: їх у дереві немає (AD-9). */
  lost: ChangeSet[];
  /** Чому open() не відкрив своє дерево. Воно лишається в сховищі недоторканим (S-5). */
  unreadable: BadTree['reason'] | 'unavailable' | 'closed' | null;
}
/** Дерево, з яким працюємо, разом із тим, що ще не записано. */
interface Doc {
  open: Open; seq: number; unsaved: ChangeSet[]; dirty: boolean;
  /** Покладене цілим: замінює те, що в сховищі. */
  whole: boolean;
  /** Щойно вибране «Ви»: лишається, навіть якщо дерево тим часом змінили інші. */
  sat?: Id;
  /** Щойно дана назва дерева: так само лишається поверх чужих змін. */
  named?: string;
}

export class Store {
  state: State = { ready: false, durable: true, own: null, open: null, failed: false, outside: 0, by: null, asks: null, lost: [], unreadable: null };
  repo!: TreeRepository;
  private subs = new Set<() => void>();
  private doc: Doc | null = null;
  /** Закриті дерева, які ще не вдалося записати: тримаємо до успіху (INV-5). */
  private waiting = new Map<Slot, Doc>();
  private saving: Promise<void> | null = null;
  private tabs: BroadcastChannel | null = null;

  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  get = () => this.state;
  private set(p: Partial<State>) { this.state = { ...this.state, ...p }; this.subs.forEach((f) => f()); }
  private docs = () => [...(this.doc ? [this.doc] : []), ...this.waiting.values()];

  /** name — окреме сховище для сторінки зі своїм запечатаним деревом. */
  async init(repo?: TreeRepository, name = 'rodovid') {
    this.repo = repo ?? (await openRepository(name));
    try {
      this.tabs = new BroadcastChannel(name);
      this.tabs.onmessage = (e) => { void this.reload(e.data as Slot); };
    } catch { /* старий браузер: працюємо без сповіщень між вкладками */ }
    this.set({ ready: true, durable: this.repo.durable, own: await this.peek() });
  }
  private async peek(): Promise<State['own']> {
    const here = this.docs().find((d) => d.open.slot === 'own');
    if (here) return brief(here.open.tree);
    try { const s = await this.repo.load('own'); return s ? brief(s.tree) : null; } catch { return null; }
  }
  private view(slot: Slot, s: Pick<Saved, 'tree' | 'undo' | 'redo'>): Open {
    const ix = indexTree(s.tree), kin = kinship(ix);
    const can = canIn(this.repo, slot);
    return { slot, tree: s.tree, ix, kin, can, root: s.tree.me, at: kin, undo: can.edit ? s.undo : [], redo: can.edit ? s.redo : [] };
  }
  private async read(slot: Slot): Promise<Saved | undefined> {
    const s = await this.repo.load(slot);
    return s && { ...s, tree: readTree(s.tree) };
  }
  /** Інша вкладка записала дерево. Якщо маємо незбережене, їх зведе докупи запис. */
  private async reload(slot: Slot, by: string | null = null) {
    const doc = this.doc, was = doc?.seq;
    if (doc?.open.slot !== slot) return;
    const s = await this.read(slot).catch(() => undefined);
    if (!s || this.doc !== doc || this.saving || doc.dirty || doc.unsaved.length || doc.seq !== was || s.seq === was) return;
    doc.seq = s.seq;
    doc.open = this.view(slot, s);
    this.set({ open: doc.open, outside: this.state.outside + 1, by });
  }
  /** Чи не змінили спільне дерево рідні. Сайт питає це, доки сторінку видно. */
  async check() {
    const doc = this.doc, slot = doc?.open.slot;
    if (!doc || !slot || isLocal(slot) || this.saving) return;
    const h = await this.repo.head?.(slot).catch(() => undefined);
    if (h === undefined || this.doc !== doc) return;
    if (!h) { this.doc = null; this.set({ open: null, unreadable: 'closed' }); return; } // доступ закрили
    if (h.asks?.n !== this.state.asks?.n || h.asks?.name !== this.state.asks?.name) this.set({ asks: h.asks ?? null });
    const can = canIn(this.repo, slot), was = doc.open.can;
    if (can.edit !== was.edit || can.host !== was.host || can.own !== was.own) {
      doc.open = { ...doc.open, can, ...(can.edit ? {} : { undo: [], redo: [] }) };
      this.set({ open: doc.open });
    }
    // Редагувати більше не можна: незбережене сервер уже не прийме, тож показуємо дерево таким, яке воно є
    if (!can.edit && !this.saving && doc.unsaved.length) {
      this.set({ lost: [...this.state.lost, ...doc.unsaved], failed: false });
      Object.assign(doc, { unsaved: [], dirty: false, sat: undefined, seq: -1 });
    }
    if (h.seq > doc.seq) await this.reload(slot, h.by);
  }

  /** Відкриває збережене дерево або, якщо його немає, створене make(). false — відкрити нічого, причина в unreadable. */
  async open(slot: Slot, make?: () => Tree): Promise<boolean> {
    if (this.state.open?.slot === slot) return true;
    await this.flush();
    let doc = this.waiting.get(slot);
    if (!doc) {
      let s: Saved | undefined, why: State['unreadable'] = null;
      try { s = await this.read(slot); } catch (e) { why = e instanceof BadTree ? e.reason : 'unavailable'; }
      if (this.get().open?.slot === slot) return true; // відкрили двічі поспіль
      // Своє дерево, яке не читається, не підміняємо новим
      if (why && slot !== 'example') { this.set({ unreadable: why }); return false; }
      if (!s && !make) { if (!isLocal(slot)) this.set({ unreadable: 'closed' }); return false; }
      doc = s ? { open: this.view(slot, s), seq: s.seq, unsaved: [], dirty: false, whole: false }
        : { open: this.view(slot, { tree: make!(), undo: [], redo: [] }), seq: 0, unsaved: [], dirty: slot === 'own', whole: !!why };
    }
    this.show(doc);
    return true;
  }
  async replace(slot: Slot, tree: Tree) {
    await this.flush();
    // Старе дерево лежить у сховищі, доки нове не записане цілком (S-4)
    let old: Saved | undefined, whole = true;
    try { old = await this.repo.load(slot); } catch { whole = false; }
    const doc: Doc = { open: this.view(slot, { tree, undo: [], redo: [] }), seq: old?.seq ?? 0, unsaved: [], dirty: true, whole };
    if (this.doc?.open.slot === slot) this.doc = null;
    this.show(doc);
    await this.flush();
    if (doc.dirty) return;
    // Знімки старого дерева прибираємо, лише коли певні, що вони нікому не потрібні
    try {
      const other = await this.repo.load(slot === 'own' ? 'example' : 'own');
      const keep = new Set([doc.open, ...this.docs().map((d) => d.open), other].flatMap((x) => [...filesOf(x)]));
      await this.repo.dropFiles([...filesOf(old)].filter((k) => !keep.has(k)));
    } catch { /* зайвий знімок у сховищі нікому не шкодить */ }
  }
  close() {
    if (!this.state.open) this.doc = null; // екран уже стер дерево
    this.park();
    this.set({ open: null, lost: [] });
    void this.flush().then(() => this.peek()).then((own) => this.set({ own }));
  }
  /** Своє дерево перенесено на сервер. */
  forgetOwn() { this.set({ own: null }); }
  private park() {
    if (this.doc && isUnsaved(this.doc)) this.waiting.set(this.doc.open.slot, this.doc);
    this.doc = null;
  }
  private show(doc: Doc) {
    // Своє дерево щойно відкрили або лишили: приклад має пропонувати «Продовжити», а не «Почати»
    const own = [doc, this.doc].find((d) => d?.open.slot === 'own');
    this.park();
    this.waiting.delete(doc.open.slot);
    this.doc = doc;
    this.set({ open: doc.open, asks: null, lost: [], unreadable: null, ...(own ? { own: brief(own.open.tree) } : {}) });
    if (doc.dirty) this.persist();
  }

  commit(cs: ChangeSet) {
    const o = this.state.open;
    if (!o?.can.edit || !cs.ops.length) return;
    this.apply(cs, [...o.undo, cs].slice(-KEEP), []);
  }
  undo(): ChangeSet | undefined {
    const o = this.state.open, last = o?.undo.at(-1);
    if (o && last) this.apply(invert(last), o.undo.slice(0, -1), [...o.redo, last]);
    return last;
  }
  redo(): ChangeSet | undefined {
    const o = this.state.open, last = o?.redo.at(-1);
    if (o && last) this.apply(last, [...o.undo, last], o.redo.slice(0, -1));
    return last;
  }
  private apply(cs: ChangeSet, undo: ChangeSet[], redo: ChangeSet[]) {
    const doc = this.doc!, tree = applyChangeSet(doc.open.tree, cs);
    // Скасувати додавання людини, від імені якої тепер дивимося, не можна: дерево лишилося б без «Ви»
    if (!tree.persons[tree.me]) throw new ConflictError(cs.ops.at(-1)!);
    doc.open = this.view(doc.open.slot, { tree, undo, redo });
    doc.unsaved.push(cs);
    doc.dirty = true;
    this.set({ open: doc.open });
    this.persist();
  }

  /** Дерево від імені іншої людини: «Ви» тепер вона. */
  sitAs(me: Id) {
    const doc = this.doc;
    if (!doc?.open.tree.persons[me] || doc.open.tree.me === me) return;
    doc.open = this.view(doc.open.slot, { ...doc.open, tree: { ...doc.open.tree, me } });
    doc.sat = me;
    doc.dirty = true;
    this.set({ open: doc.open });
    this.persist();
  }

  /** Назва лежить не в таблицях, тож у «Скасувати» не потрапляє. */
  rename(title: string) {
    const doc = this.doc;
    if (!doc?.open.can.own || doc.open.tree.title === title) return;
    doc.open = { ...doc.open, tree: { ...doc.open.tree, title } };
    doc.named = title;
    doc.dirty = true;
    this.set({ open: doc.open, ...(doc.open.slot === 'own' ? { own: brief(doc.open.tree) } : {}) });
    this.persist();
  }

  /** Записує все незбережене; зміни, зроблені під час запису, підуть наступним колом. */
  persist() {
    if (this.saving) return;
    this.saving = this.run().finally(() => { this.saving = null; });
  }
  private async run() {
    const stuck = new Set<Doc>();
    for (let doc; (doc = this.docs().find((d) => d.dirty && !stuck.has(d)));) {
      const { slot, tree, undo, redo } = doc.open, sent = doc.unsaved.length, { sat, named } = doc;
      doc.dirty = false;
      try {
        doc.seq = await this.repo.save(slot, { tree, undo, redo, seq: doc.seq }, doc.unsaved.slice(0, sent));
        if (doc.sat === sat) doc.sat = undefined;
        if (doc.named === named) doc.named = undefined;
        doc.unsaved = doc.unsaved.slice(sent);
        doc.whole = false;
        this.tabs?.postMessage(slot);
      } catch (e) {
        doc.dirty = true;
        if (!(e instanceof StaleError && this.rebase(doc, e.current))) stuck.add(doc);
      }
    }
    for (const [slot, d] of this.waiting) if (!isUnsaved(d)) this.waiting.delete(slot);
    if (this.state.failed !== stuck.size > 0) this.set({ failed: stuck.size > 0 });
  }
  /** Інша вкладка записала раніше: накладаємо свої незбережені зміни поверх її дерева. */
  private rebase(doc: Doc, cur: Saved): boolean {
    if (doc.whole) { doc.seq = cur.seq; return true; }
    let tree: Tree;
    try { tree = readTree(cur.tree); } catch { return false; } // там новіша версія сайту: не чіпаємо, своє тримаємо
    const mine: ChangeSet[] = [], lost: ChangeSet[] = [], same = tree.id === doc.open.tree.id;
    for (const cs of doc.unsaved) {
      const next = same ? attempt(tree, cs) : undefined;
      if (next) { tree = next; mine.push(cs); } else lost.push(cs);
    }
    if (same && doc.sat && tree.persons[doc.sat]) tree = { ...tree, me: doc.sat }; else doc.sat = undefined;
    if (same && doc.named !== undefined) tree = { ...tree, title: doc.named }; else doc.named = undefined;
    doc.open = this.view(doc.open.slot, { tree, undo: [...cur.undo, ...mine].slice(-KEEP), redo: [] });
    doc.seq = cur.seq;
    doc.unsaved = mine;
    doc.dirty = mine.length > 0 || !!doc.sat || doc.named !== undefined;
    if (doc === this.doc) this.set({ open: doc.open, outside: this.state.outside + 1, by: null, lost: [...this.state.lost, ...lost] });
    return true;
  }
  async flush() { while (this.saving) await this.saving; }
  get dirty() { return this.docs().some(isUnsaved); }
}
const brief = (t: Tree) => ({ title: String(t?.title ?? ''), people: Object.keys(t?.persons ?? {}).length });
const isUnsaved = (d: Doc) => d.dirty || d.unsaved.length > 0;
/** Зміна поверх чужого дерева: записи могли не збігтися, людину могли видалити, а два зв'язки разом — замкнути коло (D-1). */
function attempt(tree: Tree, cs: ChangeSet): Tree | undefined {
  try {
    const next = applyChangeSet(tree, cs);
    return broken(next) || (hasLoop(indexTree(next)) && !hasLoop(indexTree(tree))) ? undefined : next;
  } catch { return undefined; }
}

export const store = new Store();
export const useStore = () => useSyncExternalStore(store.subscribe, store.get);
