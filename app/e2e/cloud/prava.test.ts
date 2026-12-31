import { beforeAll, describe, expect, it } from 'vitest';
import { sampleTree } from '../../src/data/sample';
import type { Tree } from '../../src/core/types';
// @ts-expect-error звичайний модуль без типів
import { as, byGoogle, byPassword, call, migrate, openBase } from './base.mjs';

type Row = Record<string, unknown>;
interface Kin { host: boolean; link: string | null; door: string; fresh: string; members: { id: string; name: string; role: string; me: boolean; by: string | null }[]; guests: { email: string; role: string }[]; asks: { id: string; name: string; email: string; sure: boolean }[] }
interface Knock { state: string; tree?: string }
const doc = (title = 'Родина'): Tree => ({ ...sampleTree('uk'), title });
let db: { query: (q: string, a?: unknown[]) => Promise<{ rows: Row[] }> }, n = 0;
const rpc = <T = unknown>(u: { id: string } | null, fn: string, args: Row = {}) => call(db, u?.id, fn, args) as Promise<T>;
const closed = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: '42501' });
const google = (name: string, email = `g${n++}@example.test`) => byGoogle(db, name, email) as Promise<{ id: string; email: string }>;
const password = (name: string, email = `p${n++}@example.test`) => byPassword(db, name, email, 'слово') as Promise<{ id: string; email: string }>;
async function home() {
  const owner = await google('Олена'), tree = await rpc<string>(owner, 'create_tree', { doc: doc(), person: null });
  const kin = (u = owner) => rpc<Kin>(u, 'kin_of', { tree }), link = (await kin()).link!;
  /** Людина просить доступ, власниця впускає. */
  const join = async (u: { id: string }, role?: string) => { await rpc(u, 'knock', { token: link, ask: true }); await rpc(owner, 'admit', { tree, who: u.id, yes: true }); if (role) await rpc(owner, 'set_role', { tree, who: u.id, role }); return u; };
  return { owner, tree, kin, link, join };
}
beforeAll(async () => { db = await openBase(); }, 60_000);

describe('посилання', () => {
  it('саме нічого не відкриває: чужий лише просить, а дерево бачить після згоди', async () => {
    const { owner, tree, kin, link } = await home(), roman = await password('Роман');
    expect(await rpc(null, 'invite_info', { token: link })).toEqual({ title: '' });
    await closed(rpc(null, 'knock', { token: link }));
    expect(await rpc(roman, 'knock', { token: link })).toEqual({ state: 'new' });
    expect((await kin()).asks, 'подивився, але не просив').toEqual([]);
    expect(await rpc(roman, 'knock', { token: link, ask: true })).toEqual({ state: 'waiting' });
    expect(await rpc(roman, 'load_tree', { tree })).toBeNull();
    await closed(rpc(roman, 'kin_of', { tree }));
    await closed(rpc(roman, 'admit', { tree, who: roman.id, yes: true }));
    expect((await kin()).asks).toEqual([{ id: roman.id, name: 'Роман', email: roman.email, sure: false }]);
    expect(await rpc(owner, 'tree_head', { tree })).toMatchObject({ role: 'owner', host: true, asks: { n: 1, name: 'Роман' } });

    await rpc(owner, 'admit', { tree, who: roman.id, yes: true });
    expect(await rpc(roman, 'knock', { token: link })).toMatchObject({ state: 'in', tree });
    expect(await rpc(roman, 'load_tree', { tree })).toMatchObject({ role: 'viewer', host: false });
    expect(await rpc(owner, 'tree_head', { tree })).toMatchObject({ asks: { n: 0 } });
  });
  it('відмова: попросити знову можна лише наступного дня', async () => {
    const { owner, tree, kin, link } = await home(), x = await password('Хтось');
    await rpc(x, 'knock', { token: link, ask: true });
    await rpc(owner, 'admit', { tree, who: x.id, yes: false });
    expect(await rpc(x, 'knock', { token: link, ask: true })).toEqual({ state: 'refused' });
    expect((await kin()).asks).toEqual([]);
    await db.query(`update public.asks set at = now() - interval '25 hours' where user_id = $1`, [x.id]);
    expect(await rpc(x, 'knock', { token: link })).toEqual({ state: 'new' });
    expect(await rpc(x, 'knock', { token: link, ask: true })).toEqual({ state: 'waiting' });
  });
  it('вимкнене не діє для чужих, а учасника веде в дерево; нове — інше', async () => {
    const { owner, tree, link, join } = await home(), mom = await join(await password('Мама')), x = await password('Хтось');
    expect(await rpc(owner, 'set_link', { tree, live: false })).toBeNull();
    expect(await rpc(null, 'invite_info', { token: link })).toBeNull();
    expect(await rpc(x, 'knock', { token: link, ask: true })).toEqual({ state: 'off' });
    expect(await rpc(mom, 'knock', { token: link })).toMatchObject({ state: 'in', tree });
    const next = await rpc<string>(owner, 'set_link', { tree, live: true });
    expect(next).toMatch(/^[\da-f]{64}$/);
    expect(next).not.toBe(link);
    expect(await rpc(x, 'knock', { token: next })).toEqual({ state: 'new' });
    expect(await rpc(x, 'knock', { token: 'f'.repeat(64), ask: true })).toEqual({ state: 'off' });
  });
});

describe('пошта наперед', () => {
  it('впускає одразу лише того, чию пошту підтвердив Google', async () => {
    const { owner, tree, kin, link } = await home(), a = `Mariia.K${n++}+rodyna@Gmail.com`;
    await rpc(owner, 'add_guests', { tree, emails: [a, ` ${a.toUpperCase()} `] });
    expect((await kin()).guests).toEqual([{ email: a.toLowerCase(), role: 'viewer', mine: true }]);
    const real = await google('Марія', a.toLowerCase().replace('+rodyna', '').replace('mariia.', 'mari.ia'));
    expect(await rpc<Knock>(real, 'knock', { token: link })).toMatchObject({ state: 'in', tree });
    expect((await kin()).guests).toEqual([]);
    // Уже в дереві: удруге не чекаємо
    await rpc(owner, 'add_guests', { tree, emails: [a] });
    expect((await kin()).guests).toEqual([]);
  });
  it('пароль пошти не доводить, навіть якщо згодом той самий запис відкрили через Google', async () => {
    const { owner, tree, kin, link } = await home(), aunt = `titka${n++}@example.test`;
    await rpc(owner, 'add_guests', { tree, emails: [aunt] });
    const thief = await password('Тітка Оля', aunt);
    expect(await rpc(thief, 'knock', { token: link })).toEqual({ state: 'new' });
    await rpc(thief, 'knock', { token: link, ask: true });
    expect((await kin()).asks).toMatchObject([{ name: 'Тітка Оля', email: aunt, sure: false }]);
    // Справжня тітка входить через Google у запис, який чужий зайняв паролем: пароль чужого досі діє, тож не впускаємо зовсім, навіть за згодою
    expect((await google('Тітка Оля', aunt)).id).toBe(thief.id);
    expect(await rpc(thief, 'knock', { token: link, ask: true })).toEqual({ state: 'mixed' });
    expect((await kin()).asks).toEqual([]);
    await closed(rpc(owner, 'admit', { tree, who: thief.id, yes: true }));
    expect(await rpc(thief, 'load_tree', { tree })).toBeNull();
  });
  it('пошта в профілі, яку людина змінила сама, нічого не дає', async () => {
    const { owner, tree, link } = await home(), aunt = `titka${n++}@example.test`, thief = await google('Чужий');
    await rpc(owner, 'add_guests', { tree, emails: [aunt] });
    await db.query('update auth.users set email = $2 where id = $1', [thief.id, aunt]);
    expect(await rpc(thief, 'knock', { token: link })).toEqual({ state: 'new' });
  });
  it('уже просив, а тоді додали за поштою: запит зникає, вхід відкрито', async () => {
    const { owner, tree, kin, link } = await home(), x = await google('Ігор');
    await rpc(x, 'knock', { token: link, ask: true });
    expect((await kin()).asks).toMatchObject([{ sure: true }]);
    await rpc(owner, 'add_guests', { tree, emails: [x.email] });
    expect((await kin()).asks).toEqual([]);
    expect(await rpc(x, 'knock', { token: link })).toMatchObject({ state: 'in' });
  });
  it('хто вже в дереві з паролем, того вхід через Google не виганяє', async () => {
    const { tree, link, join } = await home(), mom = await join(await password('Мама'), 'editor');
    expect((await google('Мама', mom.email)).id).toBe(mom.id);
    expect(await rpc(mom, 'knock', { token: link })).toMatchObject({ state: 'in' });
    expect(await rpc(mom, 'load_tree', { tree })).toMatchObject({ role: 'editor' });
  });
  it('прибраного не впускає його пошта, що лишилася у списку', async () => {
    const { owner, tree, link, kin } = await home(), x = await google('Ігор');
    await rpc(x, 'knock', { token: link, ask: true });
    // Двоє впускають одночасно: один додав пошту, другий натиснув «Впустити»
    await rpc(owner, 'add_guests', { tree, emails: [x.email] });
    await rpc(owner, 'admit', { tree, who: x.id, yes: true });
    expect((await kin()).guests).toEqual([]);
    await db.query(`insert into public.guests (tree_id, key, email, role) values ($1, $2, $2, 'viewer')`, [tree, x.email]);
    await rpc(owner, 'remove_member', { tree, member: x.id });
    expect(await rpc(x, 'knock', { token: link })).toEqual({ state: 'new' });
  });
  it('не пошта — відмова; прибрана зі списку більше не впускає', async () => {
    const { owner, tree, link } = await home(), x = await google('Ігор');
    for (const e of ['ihor', 'a@b', 'a b@example.test', '@example.test']) await expect(rpc(owner, 'add_guests', { tree, emails: [e] })).rejects.toMatchObject({ code: '22023' });
    await rpc(owner, 'add_guests', { tree, emails: [x.email] });
    await rpc(owner, 'drop_guest', { tree, email: x.email });
    expect(await rpc(x, 'knock', { token: link })).toEqual({ state: 'new' });
  });
});

describe('права', () => {
  const body = [{ id: 'x', at: '2026-01-01T00:00:00Z', label: '', ops: [] }];
  it('хто переглядає, той нічого не змінює: ані дерева, ані сканів, ані прав', async () => {
    const { owner, tree, join } = await home(), v = await join(await password('Глядач'));
    const { seq } = await rpc<{ seq: number }>(v, 'load_tree', { tree });
    await closed(rpc(v, 'save_tree', { tree, base: seq, doc: doc('Моє'), body }));
    const put = (u: { id: string }, name: string) => as(db, u.id, (tx: typeof db) => tx.query(`insert into storage.objects values ('scans', $1)`, [`${tree}/${name}`]));
    await expect(put(v, 'a')).rejects.toMatchObject({ code: '42501' });
    await put(owner, 'b');
    const scans = (u: { id: string }, q: string) => as(db, u.id, async (tx: typeof db) => (await tx.query(q)).rows.length) as Promise<number>;
    expect(await scans(v, `select 1 from storage.objects where name like '${tree}/%'`), 'але бачить').toBe(1);
    expect(await scans(v, `delete from storage.objects where name like '${tree}/%' returning 1`)).toBe(0);
    for (const [fn, args] of [['set_role', { who: v.id, role: 'editor' }], ['set_share', { door: 'editor', fresh: 'editor' }], ['set_link', { live: true }], ['add_guests', { emails: ['a@example.test'] }], ['drop_guest', { email: 'a@example.test' }], ['remove_member', { member: owner.id }], ['delete_tree', {}]] as const) await closed(rpc(v, fn, { tree, ...args }));
    expect(await rpc(v, 'kin_of', { tree })).toMatchObject({ host: false, link: null, guests: [], asks: [] });
  });
  it('хто редагує, той змінює дерево, але не його назву й не права', async () => {
    const { owner, tree, join } = await home(), e = await join(await password('Мама'), 'editor');
    const { seq } = await rpc<{ seq: number }>(e, 'load_tree', { tree });
    expect(await rpc(e, 'save_tree', { tree, base: seq, doc: { ...doc('Моє дерево'), me: 'інше' }, body })).toEqual({ seq: seq + 1 });
    expect(await rpc(owner, 'load_tree', { tree })).toMatchObject({ doc: { title: 'Родина', me: 'інше' } });
    await rpc(owner, 'save_tree', { tree, base: seq + 1, doc: doc('Нова назва'), body: [] });
    expect(await rpc(e, 'load_tree', { tree })).toMatchObject({ doc: { title: 'Нова назва' } });
    for (const [fn, args] of [['set_role', { who: e.id, role: 'viewer' }], ['set_share', { door: 'editor', fresh: 'editor' }], ['set_link', { live: false }], ['add_guests', { emails: ['a@example.test'] }], ['remove_member', { member: owner.id }], ['delete_tree', {}]] as const) await closed(rpc(e, fn, { tree, ...args }));
  });
  it('власник вирішує, хто впускає і з якими правами; прибирає лише він', async () => {
    const { owner, tree, kin, link, join } = await home(), e = await join(await password('Мама'), 'editor'), v = await join(await password('Глядач')), x = await password('Роман');
    await rpc(owner, 'set_share', { tree, door: 'editor', fresh: 'editor' });
    await rpc(x, 'knock', { token: link, ask: true });
    await closed(rpc(v, 'admit', { tree, who: x.id, yes: true }));
    expect(await rpc(e, 'tree_head', { tree })).toMatchObject({ host: true, asks: { n: 1 } });
    await rpc(e, 'admit', { tree, who: x.id, yes: true });
    expect((await kin()).members.find((m) => m.id === x.id)).toMatchObject({ role: 'editor', by: 'Мама' });
    await closed(rpc(e, 'remove_member', { tree, member: x.id }));
    await rpc(owner, 'remove_member', { tree, member: x.id });
    expect(await rpc(x, 'load_tree', { tree })).toBeNull();
    expect(await rpc(x, 'knock', { token: link }), 'за посиланням назад сам не зайде').toEqual({ state: 'new' });
    // Права, які дав власник за поштою, той, хто редагує, не обійде
    const [a, b] = [await google('Ігор'), await google('Ніна')];
    await rpc(owner, 'add_guests', { tree, emails: [a.email] });
    await rpc(owner, 'set_role', { tree, who: a.email, role: 'viewer' });
    await rpc(e, 'add_guests', { tree, emails: [a.email, b.email] });
    await rpc(e, 'drop_guest', { tree, email: a.email });
    await rpc(e, 'add_guests', { tree, emails: [a.email] });
    expect((await kin(e)).guests).toEqual([{ email: a.email, role: 'viewer', mine: false }, { email: b.email, role: 'editor', mine: true }]);
    await rpc(e, 'drop_guest', { tree, email: b.email });
    await rpc(a, 'knock', { token: link });
    expect((await kin()).members.find((m) => m.id === a.id)).toMatchObject({ role: 'viewer' });
    expect((await kin()).guests).toEqual([]);
    for (const bad of [{ door: 'viewer', fresh: 'viewer' }, { door: 'owner', fresh: 'owner' }]) await expect(rpc(owner, 'set_share', { tree, ...bad })).rejects.toMatchObject({ code: '23514' });
  });
  it('ніхто не стає власником і не забирає дерева у власника', async () => {
    const { owner, tree, kin, join } = await home(), e = await join(await password('Мама'), 'editor');
    await expect(rpc(owner, 'set_role', { tree, who: e.id, role: 'owner' })).rejects.toMatchObject({ code: '22023' });
    await rpc(owner, 'set_role', { tree, who: owner.id, role: 'viewer' });
    expect((await kin()).members.find((m) => m.me)).toMatchObject({ role: 'owner' });
    await expect(rpc(owner, 'admit', { tree, who: (await password('Ніхто')).id, yes: true })).resolves.toBeFalsy();
    expect((await kin()).members, 'впустити можна лише того, хто просив').toHaveLength(2);
  });
  it('таблиць не прочитати напряму', async () => {
    const x = await password('Хтось');
    for (const t of ['trees', 'members', 'links', 'guests', 'asks', 'invites', 'changes']) await expect(as(db, x.id, (tx: typeof db) => tx.query(`select * from public.${t}`))).rejects.toMatchObject({ code: '42501' });
    for (const f of [`app.proven('${x.id}')`, `app.waiting('${x.id}')`, `app.hosts('${x.id}')`]) await expect(as(db, x.id, (tx: typeof db) => tx.query(`select ${f}`))).rejects.toMatchObject({ code: '42501' });
  });
});

it('оновлення: хто був у дереві, той лишається з тими самими правами, а його старе посилання й далі веде туди', async () => {
  const old = await openBase('20261231');
  const was = db;
  db = old;
  try {
    const owner = await google('Олена'), mom = await password('Мама'), x = await password('Чужа');
    const tree = await rpc<string>(owner, 'create_tree', { doc: doc(), person: null }), token = await rpc<string>(owner, 'invite', { tree, person: null, label: '' }), spare = await rpc<string>(owner, 'invite', { tree, person: null, label: '' });
    await rpc(mom, 'join_tree', { token });
    await migrate(old, '20261231');
    expect(await rpc(mom, 'load_tree', { tree })).toMatchObject({ role: 'editor', host: false });
    expect(await rpc(mom, 'knock', { token })).toMatchObject({ state: 'in', tree });
    expect(await rpc(mom, 'join_tree', { token }), 'вкладка зі старою версією сайту').toBe(tree);
    expect(await rpc(x, 'knock', { token: spare, ask: true }), 'невикористане особисте посилання вже нікого не впускає').toEqual({ state: 'off' });
    expect(await rpc(x, 'join_tree', { token: spare })).toBeNull();
    expect((await rpc<Kin>(owner, 'kin_of', { tree })).link).toMatch(/^[\da-f]{64}$/);
  } finally { db = was; }
}, 60_000);
