import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addMaterial, addRelative, ConflictError, editPerson, removePerson, startTree, type Add, type ChangeSet, type PersonInput } from '../core/changes';
import { broken } from '../core/checks';
import { build, dice, frozen } from '../core/fixtures';
import { kinship, readers } from '../core/kinship';
import { fullName, hasLoop, indexTree, mainClaim, mainParents } from '../core/tree';
import type { Id, Tree } from '../core/types';
import { BrowserRepository, MemoryRepository, type Saved, type Slot, type TreeRepository } from './repository';
import { sampleTree } from './sample';
import { readTree } from './schema';
import { Store } from './store';

const who = (given: string, p: Partial<PersonInput> = {}): PersonInput => ({ sex: 'm', name: { given }, status: 'family', ...p });
const people = (t: Tree) => Object.values(t.claims).filter((c) => c.kind === 'name').map((c) => fullName(c.name!)).sort();

/** Сховище, яке вміє відмовляти й чекати. */
class Moody extends MemoryRepository {
  broken = false; saves = 0;
  gate: Promise<void> | null = null;
  override async load(slot: Slot) { await this.gate; return super.load(slot); }
  override async save(slot: Slot, s: Saved) {
    this.saves++;
    await new Promise((ok) => setTimeout(ok, 1));
    if (this.broken) throw new DOMException('full', 'QuotaExceededError');
    return super.save(slot, s);
  }
}
const opened: Store[] = [];
const tab = async (repo: TreeRepository, slot?: Slot, alone = false) => {
  const s = new Store();
  opened.push(s);
  await s.init(repo);
  if (alone) (s as unknown as { tabs: BroadcastChannel }).tabs.onmessage = null;
  if (slot) expect(await s.open(slot)).toBe(true);
  return s;
};
afterEach(() => { for (const s of opened.splice(0)) (s as unknown as { tabs: BroadcastChannel }).tabs.close(); });
const tree = (s: Store) => s.state.open!.tree;
const add = (s: Store, a: Omit<Add, 'of'> & { of?: Id }, name: string) => { const r = addRelative(tree(s), { of: tree(s).me, ...a } as Add, who(name), `Додано: ${name}`); s.commit(r.change); return r; };
/** Нове своє дерево, вже записане. */
const own = async (repo: TreeRepository = new Moody()) => { const s = await tab(repo); await s.replace('own', startTree(who('Я'), 'Моя')); return { s, repo: repo as Moody }; };
const inStore = async (repo: TreeRepository, slot: Slot = 'own') => { const x = await repo.load(slot); return x && readTree(x.tree); };

describe('збереження кожної зміни (E01-REQ-10, INV-5)', () => {
  it('нове дерево й кожна зміна вже в сховищі', async () => {
    const { s, repo } = await own();
    expect(people((await inStore(repo))!)).toEqual(['Я']);
    add(s, { kind: 'father' }, 'Т'); add(s, { kind: 'sibling' }, 'Б');
    expect(s.dirty).toBe(true);
    await s.flush();
    expect(s.dirty).toBe(false);
    expect(await inStore(repo)).toEqual(tree(s));
    const again = await tab(repo, 'own');
    expect(tree(again)).toEqual(tree(s));
    expect(again.state.open!.undo).toHaveLength(2);
  });
  it('своє дерево, створене під час відкриття, теж одразу записане', async () => {
    const repo = new Moody(), s = await tab(repo);
    expect(await s.open('own', () => startTree(who('Я'), 'Моя'))).toBe(true);
    await s.flush();
    expect(await inStore(repo)).toEqual(tree(s));
  });
  it('зміни, зроблені за мить до виходу на початок, не губляться', async () => {
    const { s, repo } = await own();
    add(s, { kind: 'father' }, 'Т'); add(s, { kind: 'mother' }, 'М'); add(s, { kind: 'sibling' }, 'Б');
    s.close();
    expect(s.state.open).toBeNull();
    await s.flush();
    expect(people((await inStore(repo))!)).toEqual(['Б', 'М', 'Т', 'Я']);
    await vi.waitFor(() => expect(s.state.own).toEqual({ title: 'Моя', people: 4 }));
  });
  it('швидкі зміни не пишуться по одній, а порожня не пишеться зовсім', async () => {
    const { s, repo } = await own(), was = repo.saves;
    for (let i = 0; i < 20; i++) add(s, { kind: 'sibling' }, `Б${i}`);
    await s.flush();
    expect(repo.saves - was).toBeLessThanOrEqual(3);
    s.commit({ id: 'x', label: '', at: '', ops: [] });
    expect(s.dirty).toBe(false);
  });
  it('історія тримає сто останніх змін', async () => {
    const { s, repo } = await own();
    for (let i = 0; i < 105; i++) add(s, { kind: 'child' }, `Д${i}`);
    await s.flush();
    expect((await repo.load('own'))!.undo).toHaveLength(100);
    for (let i = 0; i < 100; i++) expect(s.undo()).toBeDefined();
    expect(s.undo()).toBeUndefined();
    expect(people(tree(s))).toHaveLength(6);
    expect(s.redo()?.label).toBe('Додано: Д5');
    add(s, { kind: 'father' }, 'Т');
    expect(s.redo()).toBeUndefined();
  });
});

describe('сховище відмовило (S-4, INV-5)', () => {
  it('зміна лишається на екрані, помилку видно, повтор записує все по одному разу', async () => {
    const { s, repo } = await own();
    repo.broken = true;
    add(s, { kind: 'father' }, 'Т'); await s.flush();
    add(s, { kind: 'mother' }, 'М'); await s.flush();
    expect(s.state).toMatchObject({ failed: true });
    expect(s.dirty).toBe(true);
    expect(people(tree(s))).toEqual(['М', 'Т', 'Я']);
    expect(people((await inStore(repo))!)).toEqual(['Я']);
    s.persist(); await s.flush();
    expect(s.state.failed).toBe(true);
    repo.broken = false;
    s.persist(); await s.flush();
    expect([s.state.failed, s.dirty]).toEqual([false, false]);
    expect(await inStore(repo)).toEqual(tree(s));
  });
  it('незаписане своє дерево переживає перегляд прикладу й не домішується до нього', async () => {
    const { s, repo } = await own();
    repo.broken = true;
    add(s, { kind: 'father' }, 'Т'); await s.flush();
    s.close();
    expect(await s.open('example', sampleTree)).toBe(true);
    s.commit(editPerson(tree(s), 'halyna', who('Галина', { sex: 'f' }), '')); await s.flush();
    expect(s.dirty).toBe(true);
    repo.broken = false;
    s.persist(); await s.flush();
    expect([s.state.failed, s.dirty]).toEqual([false, false]);
    expect(people((await inStore(repo))!)).toEqual(['Т', 'Я']);
    expect(Object.keys((await inStore(repo, 'example'))!.persons)).toHaveLength(28);
  });
  it('повернення до незаписаного дерева показує його з усіма змінами', async () => {
    const { s, repo } = await own();
    repo.broken = true;
    add(s, { kind: 'father' }, 'Т'); await s.flush();
    s.close(); await s.open('example', sampleTree); await s.open('own');
    expect(people(tree(s))).toEqual(['Т', 'Я']);
    expect(s.state.open!.undo).toHaveLength(1);
    s.undo(); repo.broken = false; s.persist(); await s.flush();
    expect(people((await inStore(repo))!)).toEqual(['Я']);
  });
  it('початок каже про своє дерево, навіть коли воно ще не записане', async () => {
    const repo = new Moody(), s = await tab(repo);
    repo.broken = true;
    await s.replace('own', startTree(who('Я'), 'Моя'));
    s.close(); await s.flush();
    await vi.waitFor(() => expect(s.state.own).toEqual({ title: 'Моя', people: 1 }));
  });
  it('нове дерево не записалося — старе лишилося в сховищі, а нове на екрані (S-4)', async () => {
    const { s, repo } = await own();
    add(s, { kind: 'father' }, 'Старий'); await s.flush();
    repo.broken = true;
    await s.replace('own', startTree(who('Нова'), 'Нове дерево'));
    expect(s.state).toMatchObject({ failed: true, open: { tree: { title: 'Нове дерево' } } });
    expect(s.dirty).toBe(true);
    expect(people((await inStore(repo))!)).toEqual(['Старий', 'Я']);
    repo.broken = false;
    s.persist(); await s.flush();
    expect(people((await inStore(repo))!)).toEqual(['Нова']);
  });
});

describe.each<[string, () => Promise<[TreeRepository, TreeRepository]>]>([
  ['пам’ять', async () => { const r = new Moody(); return [r, r]; }],
  ['браузер', async () => { const name = `tabs-${Math.random()}`; return [await BrowserRepository.open(name), await BrowserRepository.open(name)]; }],
])('дві вкладки: %s (S-3, D-7)', (_, make) => {
  const pair = async (alone = true) => {
    const [ra, rb] = await make(), a = (await own(ra)).s;
    if (alone) (a as unknown as { tabs: BroadcastChannel }).tabs.onmessage = null;
    return { a, b: await tab(rb, 'own', alone), repo: ra };
  };
  it('друга вкладка сама показує свіже дерево', async () => {
    const { a, b } = await pair(false);
    add(a, { kind: 'father' }, 'Т'); await a.flush();
    await vi.waitFor(() => expect(people(tree(b))).toEqual(['Т', 'Я']));
    expect(b.state).toMatchObject({ outside: 1, lost: [] });
    add(b, { kind: 'mother' }, 'М'); await b.flush();
    await vi.waitFor(() => expect(people(tree(a))).toEqual(['М', 'Т', 'Я']));
  });
  it('різні зміни зливаються, нічого не губиться, і про це сказано', async () => {
    const { a, b, repo } = await pair();
    add(a, { kind: 'child' }, 'Перша'); await a.flush();
    add(b, { kind: 'child' }, 'Друга'); add(b, { kind: 'spouse' }, 'Ч'); await b.flush();
    expect(people(tree(b))).toEqual(['Друга', 'Перша', 'Ч', 'Я']);
    expect(await inStore(repo)).toEqual(readTree(tree(b)));
    expect(b.state).toMatchObject({ failed: false, outside: 1, lost: [] });
    expect(b.state.open!.undo.map((c) => c.label)).toEqual(['Додано: Перша', 'Додано: Друга', 'Додано: Ч']);
    b.undo(); b.undo(); b.undo(); await b.flush();
    expect(people((await inStore(repo))!)).toEqual(['Я']);
  });
  it('та сама людина: чужа правка лишається, моя названа втраченою, а не «не вдалося зберегти»', async () => {
    const { a, b, repo } = await pair(), me = tree(a).me;
    a.commit(editPerson(tree(a), me, who('Оля'), 'Оля')); await a.flush();
    b.commit(editPerson(tree(b), me, who('Іра'), 'Іра')); add(b, { kind: 'child' }, 'Д'); await b.flush();
    expect(people((await inStore(repo))!)).toEqual(['Д', 'Оля']);
    expect(people(tree(b))).toEqual(['Д', 'Оля']);
    expect(b.state.lost.map((c) => c.label)).toEqual(['Іра']);
    expect([b.state.failed, b.dirty]).toEqual([false, false]);
  });
  it('родич для людини, яку там видалили, не лишає дерева з дірою', async () => {
    const { a, repo } = await pair();
    const kid = add(a, { kind: 'child' }, 'Д').id; await a.flush();
    const c = await tab(repo, 'own', true);
    a.commit(removePerson(tree(a), kid, 'Видалено')); await a.flush();
    add(c, { kind: 'child', of: kid }, 'Онук'); await c.flush();
    expect(c.state.lost.map((x) => x.label)).toEqual(['Додано: Онук']);
    const t = (await inStore(repo))!;
    expect(broken(t)).toBeUndefined();
    expect(people(t)).toEqual(['Я']);
  });
  it('два зв’язки, які разом замкнули б коло: другий відхилено (D-1)', async () => {
    const [ra, rb] = await make(), t = build('x');
    for (const id of ['x', 'y', 'me']) t.person(id, 'm');
    const a = await tab(ra, undefined, true);
    await a.replace('own', { ...t.tree, me: 'me' });
    const b = await tab(rb, 'own', true);
    a.commit(addRelative(tree(a), { kind: 'father', of: 'x' }, 'y', 'у — батько х').change); await a.flush();
    b.commit(addRelative(tree(b), { kind: 'father', of: 'y' }, 'x', 'х — батько у').change); await b.flush();
    const ix = indexTree((await inStore(ra))!);
    expect(hasLoop(ix)).toBe(false);
    expect(mainParents(ix, 'x').map((l) => l.parent)).toEqual(['y']);
    expect(b.state.lost).toHaveLength(1);
  });
  it('дерево, замінене в іншій вкладці, не домішується до старого й навпаки', async () => {
    const { a, b, repo } = await pair();
    await a.replace('own', startTree(who('Нова'), 'Нове'));
    add(b, { kind: 'child' }, 'Стара дитина'); await b.flush();
    expect(people((await inStore(repo))!)).toEqual(['Нова']);
    expect(tree(b).title).toBe('Нове');
    expect(b.state.lost).toHaveLength(1);
    add(b, { kind: 'child' }, 'Нова дитина'); await b.flush();
    expect(people((await inStore(repo))!)).toEqual(['Нова', 'Нова дитина']);
  });
  it('повторний запис після збою теж зливається', async () => {
    const { a, b, repo } = await pair();
    add(a, { kind: 'child' }, 'Перша'); await a.flush();
    const fail = vi.spyOn(b.repo, 'save').mockRejectedValue(new Error('full'));
    add(b, { kind: 'child' }, 'Друга'); await b.flush();
    expect(b.state.failed).toBe(true);
    fail.mockRestore();
    b.persist(); await b.flush();
    expect(people((await inStore(repo))!)).toEqual(['Друга', 'Перша', 'Я']);
    expect(b.state.failed).toBe(false);
  });
  it('випадкова робота в обох вкладках зі збоями: кожна зміна або в дереві, або названа втраченою', async () => {
    const { a, b, repo } = await pair(), r = dice(42), made = new Map<string, Store>();
    const lost = new Set<ChangeSet>();
    for (let n = 0; n < 60; n++) {
      const s = r.pick([a, b]), t = tree(s), of = r.pick(Object.keys(t.persons)), name = `Л${n}`;
      const flaky = r.next() < 0.2 ? vi.spyOn(s.repo, 'save').mockRejectedValue(new Error('full')) : null;
      try { s.commit(addRelative(t, { kind: r.pick(['father', 'sibling', 'child', 'spouse'] as const), of } as Add, who(name), name).change); made.set(name, s); } catch { /* уже двоє батьків */ }
      if (r.next() < 0.6) await s.flush();
      if (flaky) { await s.flush(); flaky.mockRestore(); }
      for (const x of [a, b]) for (const l of x.state.lost) lost.add(l);
    }
    for (const x of [a, b, a]) { x.persist(); await x.flush(); for (const l of x.state.lost) lost.add(l); }
    const t = (await inStore(repo))!, there = new Set(people(t)), gone = new Set([...lost].map((l) => l.label));
    expect(broken(t)).toBeUndefined();
    expect(hasLoop(indexTree(t))).toBe(false);
    expect([a.dirty, b.dirty, a.state.failed, b.state.failed]).toEqual([false, false, false, false]);
    for (const name of made.keys()) expect(there.has(name) !== gone.has(name), name).toBe(true);
    expect(made.size).toBeGreaterThan(40);
  });
});

describe('перегони', () => {
  it('сповіщення посеред моєї зміни не стирає її з екрана', async () => {
    const repo = new Moody(), a = (await own(repo)).s, b = await tab(repo, 'own');
    let go = () => {};
    add(a, { kind: 'father' }, 'Т'); await a.flush();
    repo.gate = new Promise((ok) => { go = ok; });
    await new Promise((ok) => setTimeout(ok, 20)); // b вже читає свіже дерево
    add(b, { kind: 'child' }, 'Д');
    go(); repo.gate = null;
    await b.flush(); await new Promise((ok) => setTimeout(ok, 20));
    expect(people(tree(b))).toEqual(['Д', 'Т', 'Я']);
    add(b, { kind: 'child' }, 'Д2'); await b.flush();
    expect(people((await inStore(repo))!)).toEqual(['Д', 'Д2', 'Т', 'Я']);
  });
  it('подвійне відкриття дає одне дерево', async () => {
    const s = await tab(new Moody());
    expect(await Promise.all([s.open('example', sampleTree), s.open('example', sampleTree)])).toEqual([true, true]);
    s.commit(editPerson(tree(s), 'halyna', who('Галя'), '')); await s.flush();
    expect(mainClaim(indexTree((await inStore(s.repo, 'example'))!), 'halyna', 'name')?.name?.given).toBe('Галя');
  });
});

describe('дерево, яке не читається (S-5)', () => {
  const put = async (repo: TreeRepository, slot: Slot, x: unknown) => { await repo.save(slot, { tree: x as Tree, undo: [], redo: [], seq: 0 }); };
  it.each([['newer', { ...sampleTree(), schemaVersion: 2, title: 'З майбутнього' }], ['broken', { ...sampleTree(), title: 'З діркою', me: 'nema' }]] as const)('%s: своє не підміняємо й не стираємо', async (why, bad) => {
    const repo = new Moody(); await put(repo, 'own', bad);
    const s = await tab(repo);
    expect(s.state.own).toEqual({ title: bad.title, people: 28 });
    expect(await s.open('own')).toBe(false);
    expect(await s.open('own', () => startTree(who('Я'), 'Моя'))).toBe(false);
    expect(s.state).toMatchObject({ unreadable: why, open: null });
    await s.flush();
    expect((await repo.load('own'))!.tree).toEqual(bad);
    // Лише коли людина сама починає спочатку
    await s.replace('own', startTree(who('Я'), 'Моя'));
    expect(s.state.unreadable).toBeNull();
    expect(people((await inStore(repo))!)).toEqual(['Я']);
  });
  it('сховище не відповіло — теж не вигадуємо порожнього дерева', async () => {
    const { repo } = await own(), s = await tab(repo);
    vi.spyOn(repo, 'load').mockRejectedValue(new Error('io'));
    expect(await s.open('own', () => startTree(who('Х'), 'Х'))).toBe(false);
    expect(s.state.unreadable).toBe('unavailable');
  });
  it('зіпсований приклад просто починається спочатку', async () => {
    const repo = new Moody(); await put(repo, 'example', { schemaVersion: 1 });
    const s = await tab(repo);
    expect(await s.open('example', sampleTree)).toBe(true);
    s.commit(editPerson(tree(s), 'halyna', who('Галя'), '')); await s.flush();
    expect(s.state.failed).toBe(false);
    expect(Object.keys((await inStore(repo, 'example'))!.persons)).toHaveLength(28);
  });
});

describe('початок, приклад і стирання', () => {
  it('приклад знає, що своє дерево вже є (E01-REQ-01)', async () => {
    const { s } = await own();
    add(s, { kind: 'father' }, 'Т');
    await s.open('example', sampleTree);
    expect(s.state.own).toEqual({ title: 'Моя', people: 2 });
  });
  it('стерте дерево не повертається з незаписаних змін', async () => {
    const { s, repo } = await own();
    repo.broken = true; add(s, { kind: 'father' }, 'Т'); await s.flush(); repo.broken = false;
    // Так робить «Стерти моє дерево» в App.tsx
    await s.repo.remove('own'); s.state.open = null; s.close(); await s.flush();
    s.persist(); await s.flush();
    expect(await repo.load('own')).toBeUndefined();
    await vi.waitFor(() => expect(s.state.own).toBeNull());
  });
  it('нове дерево забирає зі сховища лише ті знімки старого, які вже не потрібні, і тільки після запису', async () => {
    const { s, repo } = await own();
    const file = (key: string) => addMaterial(tree(s), { type: 'photo', title: key, checked: false, people: [], file: { kind: 'stored', key } }, '');
    for (const k of ['a', 'b']) { await repo.putFile(k, new Blob(['x'])); s.commit(file(k)); }
    await s.flush();
    const next = frozen({ ...tree(s), id: 'inshe', materials: Object.fromEntries(Object.entries(tree(s).materials).filter(([, m]) => m.title === 'a')) });
    const there = async () => [!!(await repo.getFile('a')), !!(await repo.getFile('b'))];
    repo.broken = true; await s.replace('own', next);
    expect(await there()).toEqual([true, true]); // старе дерево ще в сховищі, його знімки теж
    repo.broken = false; await s.replace('own', next);
    expect(await there()).toEqual([true, false]);
  });
  it('знімок, спільний із прикладом, лишається: приклад могли відкрити як своє дерево з файла', async () => {
    const { s, repo } = await own(), t = sampleTree(), id = Object.keys(t.materials)[0]!;
    t.materials[id] = { ...t.materials[id]!, file: { kind: 'stored', key: 'spilnyi' } };
    await repo.putFile('spilnyi', new Blob(['x']));
    await s.replace('example', t); await s.replace('own', t);
    await s.replace('own', startTree(who('Я'), 'Нове'));
    expect(await repo.getFile('spilnyi')).toBeDefined();
  });
});

describe('дерево від імені іншої людини («Хто ви?»)', () => {
  it('міняє лише «Ви», лишається після перезавантаження й не чіпає відомостей', async () => {
    const repo = new MemoryRepository(), s = await tab(repo);
    await s.replace('own', sampleTree('uk'));
    const was = tree(s), other = readers(s.state.open!.ix, s.state.open!.kin)[1]!;
    s.sitAs(other);
    expect(tree(s)).toEqual({ ...was, me: other });
    expect(s.state.open!.undo).toHaveLength(0);
    await s.flush();
    expect(tree(await tab(repo, 'own')).me).toBe(other);
    s.sitAs('nema');
    expect(tree(s).me).toBe(other);
  });
  it('додавання людини, від імені якої дивимося, скасувати не можна', async () => {
    const s = await tab(new MemoryRepository());
    await s.replace('own', sampleTree('uk'));
    const r = add(s, { kind: 'child' } as never, 'Зірка');
    const id = Object.keys(tree(s).persons).find((x) => !sampleTree('uk').persons[x])!;
    expect(r).toBeTruthy();
    s.sitAs(id);
    expect(() => s.undo()).toThrow(ConflictError);
    expect(tree(s).persons[id]).toBeTruthy();
    expect(broken(tree(s))).toBeFalsy();
  });
  it('пропонує себе першим, а померлих не пропонує', () => {
    const t = sampleTree('uk'), ix = indexTree(t), list = readers(ix, kinship(ix));
    expect(list[0]).toBe(t.me);
    expect(list.length).toBeGreaterThan(2);
    expect(list.filter((id) => mainClaim(ix, id, 'death'))).toEqual([]);
  });
});

describe('назва дерева', () => {
  it('лишається після перезавантаження, «Скасувати» її не чіпає', async () => {
    const repo = new MemoryRepository(), s = await tab(repo);
    await s.replace('own', sampleTree('uk'));
    add(s, { kind: 'child' } as never, 'Зірка');
    s.rename('Наш рід');
    expect(s.state.own?.title).toBe('Наш рід');
    s.undo();
    await s.flush();
    expect(tree(await tab(repo, 'own')).title).toBe('Наш рід');
  });
  it('дана одночасно з правкою в іншій вкладці: лишаються обидві', async () => {
    const repo = new MemoryRepository(), a = await tab(repo);
    await a.replace('own', sampleTree('uk'));
    const b = await tab(repo, 'own'), n = Object.keys(tree(a).persons).length;
    add(b, { kind: 'child' } as never, 'Зірка');
    await b.flush();
    a.rename('Наш рід');
    await a.flush();
    const now = tree(await tab(repo, 'own'));
    expect([now.title, Object.keys(now.persons).length]).toEqual(['Наш рід', n + 1]);
  });
});

describe('права у спільному дереві', () => {
  /** Спільне дерево: права й запити каже сервер. */
  class Shared extends MemoryRepository {
    rights = { edit: true, host: false, own: false }; asks: { n: number; name: string | null } | null = null; closed = false;
    can() { return this.rights; }
    async head(slot: Slot) { const s = await this.load(slot); return this.closed || !s ? null : { seq: s.seq, by: null, asks: this.asks }; }
    override async save(slot: Slot, s: Saved) { if (!this.rights.edit) throw new Error('closed'); return super.save(slot, s); }
  }
  const slot = 'спільне' as Slot;
  const shared = async () => { const repo = new Shared(); await repo.save(slot, { tree: sampleTree('uk'), undo: [], redo: [], seq: 0 }); return { repo, s: await tab(repo, slot) }; };
  it('хто лише переглядає, той нічого не змінює й не перейменовує', async () => {
    const { repo, s } = await shared();
    repo.rights = { edit: false, host: false, own: false };
    await s.check();
    const was = tree(s);
    add(s, { kind: 'child' }, 'Зайва');
    s.rename('Інша');
    expect(tree(s)).toBe(was);
    expect(s.dirty).toBe(false);
  });
  it('права забрали, коли зміна ще не записана: дерево повертається до спільного, а про втрачене кажемо', async () => {
    const { repo, s } = await shared(), n = Object.keys(tree(s).persons).length;
    repo.rights = { edit: false, host: false, own: false };
    add(s, { kind: 'child' }, 'Пізня');
    await s.flush();
    expect(s.state.failed).toBe(true);
    await s.check();
    expect([Object.keys(tree(s).persons).length, s.state.failed, s.dirty, s.state.lost.length, s.state.open!.undo.length]).toEqual([n, false, false, 1, 0]);
  });
  it('запити видно з першої перевірки й зникають разом із правом впускати', async () => {
    const { repo, s } = await shared();
    expect(s.state.asks).toBeNull();
    repo.asks = { n: 1, name: 'Роман' }; repo.rights = { ...repo.rights, host: true };
    await s.check();
    expect([s.state.asks, s.state.open!.can.host]).toEqual([{ n: 1, name: 'Роман' }, true]);
    repo.asks = null; repo.rights = { ...repo.rights, host: false };
    await s.check();
    expect([s.state.asks, s.state.open!.can.host]).toEqual([null, false]);
  });
});
