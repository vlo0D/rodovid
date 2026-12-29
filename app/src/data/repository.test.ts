import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addMaterial, applyChangeSet } from '../core/changes';
import { stressFamily } from '../core/fixtures';
import { BrowserRepository, filesOf, MemoryRepository, openRepository, StaleError, type Saved, type TreeRepository } from './repository';

let n = 0;
const saved = (p: Partial<Saved> = {}): Saved => ({ tree: stressFamily(), undo: [], redo: [], seq: 0, ...p });
const photo = (...b: number[]) => new Blob([new Uint8Array(b)], { type: 'image/jpeg' });
const bytes = async (b?: Blob) => (b ? [...new Uint8Array(await b.arrayBuffer())] : undefined);
const withPhoto = (key: string) => { const t = stressFamily(); t.materials.metryka!.file = { kind: 'stored', key }; return t; };

describe.each<[string, () => Promise<TreeRepository>]>([
  ['пам’ять', async () => new MemoryRepository()],
  ['браузер', async () => BrowserRepository.open(`test-${n++}`)],
])('сховище: %s (AD-7, E01-REQ-10)', (_, make) => {
  it('порожнє нічого не віддає й нічого не ламає', async () => {
    const r = await make();
    expect(await r.load('own')).toBeUndefined();
    expect(await r.getFile('nema')).toBeUndefined();
    await r.remove('own'); await r.dropFiles([]); await r.dropFiles(['nema']);
  });
  it('віддає записане без втрат, з історією змін', async () => {
    const r = await make(), t = stressFamily(), cs = addMaterial(t, { type: 'photo', title: 'Ф', checked: false, people: [] }, 'Додано');
    const s = saved({ tree: applyChangeSet(t, cs), undo: [cs] });
    expect(await r.save('own', s)).toBe(1);
    expect(await r.load('own')).toEqual({ ...s, seq: 1 });
    expect(await r.load('example')).toBeUndefined();
  });
  it('версія зростає, а запис зі старою версією відхилено з нинішнім станом (AD-9, S-3)', async () => {
    const r = await make();
    let seq = await r.save('own', saved());
    seq = await r.save('own', saved({ seq }));
    expect(seq).toBe(2);
    const e = await r.save('own', saved({ seq: 1, tree: { ...stressFamily(), title: 'Стара' } })).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(StaleError);
    expect((e as StaleError).current).toMatchObject({ seq: 2, tree: { title: 'Перевірка' } });
    expect((await r.load('own'))!.tree.title).toBe('Перевірка');
  });
  it('з двох одночасних записів проходить рівно один', async () => {
    const r = await make();
    const all = await Promise.allSettled([1, 2, 3].map(() => r.save('own', saved())));
    expect(all.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected', 'rejected']);
    expect((await r.load('own'))!.seq).toBe(1);
  });
  it('знімки: запис, заміна, видалення', async () => {
    const r = await make();
    await r.putFile('a', photo(1, 2, 255)); await r.putFile('b', photo()); await r.putFile('a', photo(9, 0));
    expect(await bytes(await r.getFile('a'))).toEqual([9, 0]);
    expect((await r.getFile('a'))!.type).toBe('image/jpeg');
    expect((await r.getFile('b'))!.size).toBe(0);
    await r.dropFiles(['a', 'nema']);
    expect(await r.getFile('a')).toBeUndefined();
    expect(await r.getFile('b')).toBeDefined();
  });
  it('стерте дерево забирає свої знімки, навіть із історії змін, а потрібні іншому дереву лишає', async () => {
    const r = await make(), t = withPhoto('svii');
    const gone = addMaterial(t, { type: 'photo', title: 'Ф', checked: false, people: [], file: { kind: 'stored', key: 'z-istorii' } }, '');
    for (const k of ['svii', 'z-istorii', 'spilnyi']) await r.putFile(k, photo(1));
    const both = addMaterial(t, { type: 'photo', title: 'Ф', checked: false, people: [], file: { kind: 'stored', key: 'spilnyi' } }, '');
    await r.save('own', saved({ tree: applyChangeSet(t, both), redo: [gone] }));
    await r.save('example', saved({ tree: withPhoto('spilnyi') }));
    await r.remove('own');
    expect(await r.load('own')).toBeUndefined();
    expect(await Promise.all(['svii', 'z-istorii', 'spilnyi'].map(async (k) => !!(await r.getFile(k))))).toEqual([false, false, true]);
    expect(await r.load('example')).toBeDefined();
  });
});

describe('знімки дерева', () => {
  it('рахує теперішні й ті, які ще можна повернути', () => {
    expect([...filesOf(saved({ tree: withPhoto('x') }))]).toEqual(['x']);
    expect(filesOf(undefined).size).toBe(0);
  });
  it('у PDF два файли: картинка й сам документ', () => {
    const t = withPhoto('x');
    t.materials.metryka!.file = { kind: 'stored', key: 'x', doc: 'd', pages: 2 };
    expect([...filesOf(saved({ tree: t }))]).toEqual(['x', 'd']);
  });
});

describe('сховище браузера', () => {
  it('невдалий запис не псує старого й не лишає помилок без нагляду (S-4)', async () => {
    const r = await BrowserRepository.open(`test-${n++}`);
    await r.save('own', saved());
    const bad = saved({ seq: 1 });
    (bad.tree as unknown as Record<string, unknown>).title = () => 'не копіюється';
    await expect(r.save('own', bad)).rejects.toThrow();
    expect(await r.load('own')).toMatchObject({ seq: 1, tree: { title: 'Перевірка' } });
    expect(await r.save('own', saved({ seq: 1 }))).toBe(2);
  });
  it('дані переживають закриття вкладки', async () => {
    const name = `test-${n++}`;
    await (await BrowserRepository.open(name)).save('own', saved());
    expect((await (await BrowserRepository.open(name)).load('own'))!.tree).toEqual(stressFamily());
  });
});

describe('коли сховища немає (S-1)', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  it('звичайний браузер — постійне сховище', async () => expect((await openRepository()).durable).toBe(true));
  it('заборонене — пам’ять', async () => {
    vi.stubGlobal('indexedDB', { open() { throw new DOMException('denied', 'SecurityError'); } });
    expect((await openRepository()).durable).toBe(false);
    vi.stubGlobal('indexedDB', undefined);
    expect((await openRepository()).durable).toBe(false);
  });
  it('мовчазне — пам’ять за кілька секунд', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('indexedDB', { open: () => new EventTarget() });
    const r = openRepository();
    await vi.advanceTimersByTimeAsync(3000);
    expect((await r).durable).toBe(false);
  });
});
