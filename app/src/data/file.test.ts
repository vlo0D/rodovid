import { describe, expect, it } from 'vitest';
import { stressFamily } from '../core/fixtures';
import { LIMITS, TABLES } from '../core/types';
import { readFile, writeFile } from './file';
import { MemoryRepository } from './repository';
import { sampleTree } from './sample';
import { BadTree, readTree } from './schema';

const blob = (b: Uint8Array<ArrayBuffer>, type = 'image/jpeg') => new Blob([b], { type });
const bytes = async (b?: Blob) => (b ? new Uint8Array(await b.arrayBuffer()) : undefined);
const every = Uint8Array.from({ length: 70_000 }, (_, i) => (i * 7 + (i >> 8)) % 256);
const reason = (p: Promise<unknown> | (() => unknown)) => Promise.resolve().then(() => (typeof p === 'function' ? p() : p)).then(() => 'прочитано', (e: unknown) => (e instanceof BadTree ? e.reason : e));
const json = () => JSON.parse(JSON.stringify(stressFamily())) as Record<string, never>;

describe('дерево з фото у файл і назад (E01-REQ-11, INV-7)', () => {
  it('без втрат, усі байти знімка на місці', async () => {
    const from = new MemoryRepository(), to = new MemoryRepository(), tree = stressFamily();
    tree.materials.druhe = { id: 'druhe', type: 'photo', title: '“Лапки” \u2028 і 👵 </script>', checked: false, people: ['me'], file: { kind: 'stored', key: 'foto-2' } };
    await from.putFile('foto-metryky', blob(every)); await from.putFile('foto-2', blob(new Uint8Array(0), 'image/png'));
    const text = await writeFile(tree, from);
    expect(await readFile(text, to)).toEqual(tree);
    expect(await bytes(await to.getFile('foto-metryky'))).toEqual(every);
    expect((await to.getFile('foto-metryky'))!.type).toBe('image/jpeg');
    expect(await to.getFile('foto-2')).toMatchObject({ size: 0, type: 'image/png' });
    expect(JSON.parse(await writeFile(await readFile(text, to), to))).toEqual(JSON.parse(text)); // порядок полів може бути інший
  });
  it('PDF їде разом із картинкою першої сторінки', async () => {
    const from = new MemoryRepository(), to = new MemoryRepository(), tree = stressFamily();
    tree.materials.metryka!.file = { kind: 'stored', key: 'storinka', doc: 'papir', pages: 3 };
    await from.putFile('storinka', blob(every)); await from.putFile('papir', blob(every, 'application/pdf'));
    expect(await readFile(await writeFile(tree, from), to)).toEqual(tree);
    expect((await to.getFile('papir'))!.type).toBe('application/pdf');
    expect(await bytes(await to.getFile('papir'))).toEqual(every);
  });
  it('великий знімок на 20 МБ', async () => {
    const from = new MemoryRepository(), to = new MemoryRepository(), big = new Uint8Array(20_000_000).fill(171);
    await from.putFile('foto-metryky', blob(big));
    await readFile(await writeFile(stressFamily(), from), to);
    expect((await to.getFile('foto-metryky'))!.size).toBe(big.length);
  });
  it('знімок загубився — дерево все одно зберігається', async () => {
    expect(await readFile(await writeFile(stressFamily(), new MemoryRepository()), new MemoryRepository())).toEqual(stressFamily());
  });
  it('приклад теж проходить туди й назад', async () => {
    const r = new MemoryRepository();
    expect(await readFile(await writeFile(sampleTree(), r), r)).toEqual(sampleTree());
  });
});

describe('чужий або зіпсований файл (S-5, P-7, P-8)', () => {
  const pack = (tree: unknown, files: unknown = {}) => JSON.stringify({ format: 'rodovid', tree, files });
  it.each([
    ['порожній', ''], ['не JSON', '{"format":"rodovid"'], ['null', 'null'], ['число', '5'], ['масив', '[]'], ['чужий формат', '{"format":"gedcom"}'], ['без дерева', '{"format":"rodovid"}'],
    ['дерево — текст', pack('дерево')], ['дерево — масив', pack([])], ['знімок не картинка', pack(stressFamily(), { 'foto-metryky': 'data:text/html;base64,PGI+' })], ['знімок SVG', pack(stressFamily(), { 'foto-metryky': 'data:image/svg+xml;base64,PGI+' })],
    ['знімок зіпсований', pack(stressFamily(), { 'foto-metryky': 'data:image/png;base64,@@@' })], ['знімок обірваний', pack(stressFamily(), { 'foto-metryky': 'data:image/png;base64,abcde' })], ['знімок — число', pack(stressFamily(), { 'foto-metryky': 5 })],
  ])('%s — зрозуміла відмова', async (_, text) => {
    const r = new MemoryRepository();
    expect(await reason(readFile(text, r))).toBe('broken');
    expect(await r.getFile('foto-metryky')).toBeUndefined();
  });
  it('один зіпсований знімок — не пишемо жодного', async () => {
    const r = new MemoryRepository(), t = stressFamily();
    t.materials.b = { id: 'b', type: 'photo', title: '', checked: false, people: [], file: { kind: 'stored', key: 'k2' } };
    expect(await reason(readFile(pack(t, { 'foto-metryky': 'data:image/png;base64,AAAA', k2: 'data:image/png;base64,?' }), r))).toBe('broken');
    expect(await r.getFile('foto-metryky')).toBeUndefined();
  });
  it('зайвих знімків не беремо', async () => {
    const r = new MemoryRepository();
    await readFile(pack(stressFamily(), { chuzhyi: 'data:image/png;base64,AAAA' }), r);
    expect(await r.getFile('chuzhyi')).toBeUndefined();
  });
  it('новіша версія має окрему причину', async () => {
    expect(await reason(readFile(pack({ ...stressFamily(), schemaVersion: 2, novyna: {} }), new MemoryRepository()))).toBe('newer');
    for (const v of [0, -1, '1', null, NaN]) expect(await reason(() => readTree({ ...stressFamily(), schemaVersion: v })), String(v)).toBe('broken');
  });
});

describe('перевірка дерева', () => {
  const change = (f: (t: ReturnType<typeof stressFamily>) => void) => { const t = json() as never as ReturnType<typeof stressFamily>; f(t); return reason(() => readTree(t)); };
  it('ціле дерево читається, зайві поля відпадають, оригінал не змінюється', () => {
    const t = { ...json(), zaive: 1 } as Record<string, unknown>;
    expect(readTree(t)).toEqual(stressFamily());
    expect(t.zaive).toBe(1);
  });
  it.each<[string, (t: ReturnType<typeof stressFamily>) => void]>([
    ['немає «мене»', (t) => { t.me = 'nema'; }],
    ['«я» — службове слово', (t) => { t.me = 'constructor'; }],
    ['зв’язок із невідомою дитиною', (t) => { t.links['u-did-mama-did']!.child = 'nema'; }],
    ['зв’язок зі службовим словом', (t) => { t.links['u-did-mama-did']!.parent = '__proto__'; }],
    ['зв’язок у невідомій сім’ї', (t) => { t.links['u-did-mama-did']!.union = 'toString'; }],
    ['батько не з цієї сім’ї', (t) => { t.links['u-did-mama-did']!.parent = 'chuzha'; }],
    ['троє в шлюбі', (t) => { t.unions['u-did']!.partners.push('me'); }],
    ['шлюб із собою', (t) => { t.unions['u-did']!.partners = ['did', 'did']; }],
    ['невідомий партнер', (t) => { t.unions['u-orel']!.partners = ['nema']; }],
    ['факт про нікого', (t) => { t.claims['me-name']!.subject = 'nema'; }],
    ['шлюб про людину', (t) => { t.claims['u-mii-marriage']!.subject = 'me'; }],
    ['цитата без матеріалу', (t) => { t.citations['c-metryka']!.material = 'nema'; }],
    ['знахідка про нікого', (t) => { t.proposals.znakhidka!.items[0]!.person = 'nema'; }],
    ['запис під чужим номером', (t) => { t.persons.chuzha!.id = 'me'; }],
    ['невідома стать', (t) => { (t.persons.me as { sex: string }).sex = 'x'; }],
    ['дата не день', (t) => { t.claims['me-birth']!.date!.from = '1990'; }],
    ['задовге прізвище', (t) => { t.claims['me-name']!.name!.surname = 'я'.repeat(LIMITS.short + 1); }],
    ['задовга нотатка', (t) => { t.claims['me-name']!.text = 'я'.repeat(LIMITS.note + 1); }],
    ['задовгий номер', (t) => { const id = 'x'.repeat(81); t.persons[id] = { id, sex: 'm' }; }],
    ['номер із крапкою', (t) => { t.persons['a.b'] = { id: 'a.b', sex: 'm' }; }],
    ['таблиці немає', (t) => { delete (t as Partial<typeof t>).claims; }],
  ])('%s — відмова', async (_, f) => expect(await change(f)).toBe('broken'));
  it('«__proto__» як ключ не проходить і не псує спільних об’єктів', async () => {
    for (const table of TABLES) for (const id of ['__proto__', 'constructor', 'hasOwnProperty']) {
      const text = JSON.stringify(stressFamily()).replace(`"${table}":{`, `"${table}":{"${id}":{"id":"${id}","sex":"m","polluted":true},`);
      const got = await reason(() => readTree(JSON.parse(text)));
      if (id !== '__proto__') expect(got, `${table}/${id}`).toBe('broken');
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    }
    const t = JSON.parse(JSON.stringify(stressFamily()).replace('"persons":{', '"persons":{"__proto__":{"id":"__proto__","sex":"m"},').replace('"me":"me"', '"me":"__proto__"'));
    expect(await reason(() => readTree(t))).toBe('broken');
  });
  it('межі довжини — рівно ті, які лишає ядро', () => {
    const t = stressFamily();
    t.claims['me-name']!.name!.surname = 'я'.repeat(LIMITS.short); t.claims['me-name']!.text = 'я'.repeat(LIMITS.note);
    expect(readTree(t)).toEqual(t);
  });
  it('файл першої версії читатиметься завжди (S-5)', () => {
    // Не змінювати: це зразок того, що вже лежить у людей
    const v1 = '{"schemaVersion":1,"id":"0190a1b2-0000-7000-8000-000000000001","title":"Родина: Гай","me":"0190a1b2-0000-7000-8000-000000000002","persons":{"0190a1b2-0000-7000-8000-000000000002":{"id":"0190a1b2-0000-7000-8000-000000000002","sex":"f","living":true},"0190a1b2-0000-7000-8000-000000000005":{"id":"0190a1b2-0000-7000-8000-000000000005","sex":"m"}},"unions":{"0190a1b2-0000-7000-8000-000000000006":{"id":"0190a1b2-0000-7000-8000-000000000006","partners":[],"status":"family"}},"links":{"0190a1b2-0000-7000-8000-000000000007":{"id":"0190a1b2-0000-7000-8000-000000000007","child":"0190a1b2-0000-7000-8000-000000000002","parent":null,"union":"0190a1b2-0000-7000-8000-000000000006","type":"birth","status":"family"}},"claims":{"0190a1b2-0000-7000-8000-000000000003":{"id":"0190a1b2-0000-7000-8000-000000000003","subject":"0190a1b2-0000-7000-8000-000000000002","kind":"name","status":"family","origin":"додали ви","preferred":true,"name":{"surname":"Гай","given":"Оля"}},"0190a1b2-0000-7000-8000-000000000004":{"id":"0190a1b2-0000-7000-8000-000000000004","subject":"0190a1b2-0000-7000-8000-000000000002","kind":"birth","status":"family","preferred":true,"date":{"text":"бл. 1990","from":"1985-01-01","to":"1995-12-31"}}},"materials":{},"citations":{},"proposals":{}}';
    expect(readTree(JSON.parse(v1))).toEqual(JSON.parse(v1));
  });
});
