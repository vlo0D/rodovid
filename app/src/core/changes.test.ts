import { describe, expect, it } from 'vitest';
import {
  addMaterial, addRelative, applyChangeSet, ConflictError, currentText, decide, editPerson, invert, isStale, LoopError, ParentsError, preferClaim, removalImpact, removeMaterial, removePerson, rival, setMarriage, setStatus, startTree,
  type Add, type ChangeSet, type PersonInput,
} from './changes';
import { broken } from './checks';
import { parseDate } from './dates';
import { build, dice, frozen, stressFamily, syntheticTree } from './fixtures';
import { kinship } from './kinship';
import { buildNodes, layout } from './layout';
import { childrenOfUnion, claimsOf, face, hasLoop, homeUnion, indexTree, mainClaim, mainParents, siblings, unions } from './tree';
import { LIMITS, type Id, type ProposalItem, type Tree } from './types';

const who = (given: string, sex: PersonInput['sex'] = 'm', p: Partial<PersonInput> = {}): PersonInput => ({ sex, name: { given, surname: 'Гай' }, status: 'family', ...p });
const start = () => frozen(startTree(who('Я', 'f', { living: true }), 'Родина'));

/** Застосовує зміну й перевіряє все, що має бути правдою після будь-якої операції. */
function apply(tree: Tree, cs: ChangeSet): Tree {
  const before = structuredClone(tree), next = applyChangeSet(tree, cs);
  expect(tree).toEqual(before);
  expect(broken(next)).toBeUndefined();
  const back = applyChangeSet(next, invert(cs));
  expect(back).toEqual(before);
  expect(applyChangeSet(back, cs)).toEqual(next);
  expect(applyChangeSet(back, invert(invert(cs)))).toEqual(next);
  return frozen(next);
}
const add = (tree: Tree, a: Add, w: PersonInput | Id) => { const r = addRelative(tree, a, w, 'Додано'); return { tree: apply(tree, r.change), id: r.id, change: r.change }; };
const names = (tree: Tree, ids: Id[]) => { const ix = indexTree(tree); return ids.map((i) => face(ix, i).name.given).sort(); };
const parentsOf = (tree: Tree, id: Id) => names(tree, mainParents(indexTree(tree), id).map((l) => l.parent!));
const sibsOf = (tree: Tree, id: Id) => { const ix = indexTree(tree); return siblings(ix, id).map((s) => face(ix, s.id).name.given + (s.half ? `:${s.half}` : '')).sort(); };

describe('повернення змін (E01-REQ-08, INV-6)', () => {
  const s = frozen(stressFamily());
  const input = who('Новий', 'm', { birth: parseDate('близько 1900'), birthPlace: 'Вербівка', death: parseDate('1970'), maiden: 'Лис', note: 'перший\nдругий', origin: 'розповіла мама' });
  it.each<[string, () => ChangeSet]>([
    ['батько', () => addRelative(s, { kind: 'father', of: 'tato' }, input, '').change],
    ['мати', () => addRelative(s, { kind: 'mother', of: 'korin' }, input, '').change],
    ['брат', () => addRelative(s, { kind: 'sibling', of: 'baba' }, input, '').change],
    ['зведений брат', () => addRelative(s, { kind: 'sibling', of: 'me', shared: 'mama' }, input, '').change],
    ['чоловік', () => addRelative(s, { kind: 'spouse', of: 'me' }, input, '').change],
    ['чоловік, що став батьком', () => addRelative(s, { kind: 'spouse', of: 'baba', adopt: 'u-baba' }, input, '').change],
    ['дитина', () => addRelative(s, { kind: 'child', of: 'me', union: 'u-mii' }, input, '').change],
    ['дитина без другого з батьків', () => addRelative(s, { kind: 'child', of: 'brat' }, input, '').change],
    ['редагування', () => editPerson(s, 'pradid', input, '')],
    ['редагування з очищенням', () => editPerson(s, 'mama', { sex: 'f', name: {}, status: 'candidate' }, '')],
    ['видалення дядька з тринадцятьма дітьми', () => removePerson(s, 'diadko', '')],
    ['видалення прадіда з доказом і знахідкою', () => removePerson(s, 'pradid', '')],
    ['видалення людини зі шлюбом без дітей', () => removePerson(s, 'tretia', '')],
    ['шлюб', () => setMarriage(s, 'u-mii', parseDate('07.2013'), 'Вербівка', '')],
    ['шлюб прибрано', () => setMarriage(s, 'u-mii', null, ' ', '')],
    ['ступінь', () => setStatus(s, 'korin', 'rejected', '')],
    ['інша версія головна', () => preferClaim(s, 'pradid-birth-2', '')],
    ['матеріал', () => addMaterial(s, { type: 'photo', title: 'Фото', checked: false, people: ['me'] }, '')],
    ['матеріал прибрано', () => removeMaterial(s, 'metryka', '')],
    ['знахідку прийнято', () => decide(s, 'znakhidka', 'z-death', 'accepted', '')],
    ['знахідку прийнято, головна стара', () => decide(s, 'znakhidka', 'z-death', 'accepted', '', false)],
    ['знахідку відхилено', () => decide(s, 'znakhidka', 'z-variant', 'rejected', '')],
  ])('%s: туди й назад без сліду', (_, make) => { const cs = make(); expect(cs.ops.length).toBeGreaterThan(0); apply(s, cs); });

  it('зміна без змісту порожня', () => {
    expect(setStatus(s, 'me', 'family', '').ops).toEqual([]);
    expect(preferClaim(s, 'me-birth', '').ops).toEqual([]);
  });
  it('чужу новішу правку не затирає, а дерево лишається цілим (D-7, AD-9)', () => {
    const t = start(), mine = editPerson(t, t.me, who('Оля', 'f'), ''), other = editPerson(t, t.me, who('Іра', 'f'), '');
    const after = applyChangeSet(t, other), copy = structuredClone(after);
    expect(() => applyChangeSet(after, mine)).toThrow(ConflictError);
    expect(after).toEqual(copy);
    const later = applyChangeSet(after, editPerson(after, t.me, who('Юля', 'f'), ''));
    expect(() => applyChangeSet(later, invert(other))).toThrow(ConflictError);
  });
  it('додати двічі той самий набір не можна', () => {
    const t = start(), cs = addRelative(t, { kind: 'father', of: t.me }, who('Т'), '').change;
    expect(() => applyChangeSet(applyChangeSet(t, cs), cs)).toThrow(ConflictError);
  });
  it('порядок полів і порожні поля не вважаються чужою зміною', () => {
    const t = start(), cs = editPerson(t, t.me, who('Оля', 'f', { living: true }), '');
    const turned = structuredClone(t) as Tree;
    for (const c of Object.values(turned.claims)) turned.claims[c.id] = { ...Object.fromEntries(Object.entries(c).reverse()), place: undefined } as never;
    expect(() => applyChangeSet(turned, cs)).not.toThrow();
  });
  it('ідентифікатор «__proto__» чи «constructor» не псує спільних об’єктів', () => {
    const t = start();
    for (const id of ['__proto__', 'constructor', 'toString']) {
      const op = { table: 'persons' as const, id, after: { id, sex: 'm' as const, polluted: true } };
      try { applyChangeSet(t, { id: 'x', label: '', at: '', ops: [op] }); } catch (e) { expect(e).toBeInstanceOf(ConflictError); }
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    }
  });
});

describe('додавання (E01-REQ-02, E01-REQ-03, D-13)', () => {
  it('брат і сестра без батьків — одна сім’я, а доданий згодом батько діє для всіх', () => {
    const t0 = start(), me = t0.me;
    const a = add(t0, { kind: 'sibling', of: me }, who('Брат'));
    const b = add(a.tree, { kind: 'sibling', of: a.id }, who('Сестра', 'f'));
    expect(sibsOf(b.tree, me)).toEqual(['Брат', 'Сестра']);
    expect(Object.keys(b.tree.unions)).toHaveLength(1);
    const c = add(b.tree, { kind: 'father', of: b.id }, who('Батько'));
    for (const id of [me, a.id, b.id]) expect(parentsOf(c.tree, id)).toEqual(['Батько']);
    const d = add(c.tree, { kind: 'mother', of: me }, who('Мати', 'f'));
    for (const id of [me, a.id, b.id]) { expect(parentsOf(d.tree, id)).toEqual(['Батько', 'Мати']); expect(sibsOf(d.tree, id)).toHaveLength(2); }
    expect(Object.values(d.tree.links).filter((l) => !l.parent)).toEqual([]);
    expect(Object.values(d.tree.unions)).toHaveLength(1);
  });
  it('чоловік, що стає батьком наявних дітей, і чоловік, що не стає', () => {
    const s = frozen(stressFamily());
    const yes = add(s, { kind: 'spouse', of: 'baba', adopt: 'u-baba' }, who('Дід'));
    expect(mainParents(indexTree(yes.tree), 'diadko').map((l) => l.parent)).toEqual([yes.id, 'baba']);
    const no = add(s, { kind: 'spouse', of: 'baba' }, who('Дід'));
    expect(mainParents(indexTree(no.tree), 'diadko').map((l) => l.parent)).toEqual(['baba']);
    const kid = add(no.tree, { kind: 'child', of: 'baba', union: unions(indexTree(no.tree), 'baba').find((u) => u.id !== 'u-baba')!.id }, who('Пізній'));
    expect(sibsOf(kid.tree, 'tato')).toEqual(['Петро', 'Пізній:mother']);
    expect(sibsOf(kid.tree, kid.id)).toEqual(['Іван:mother', 'Петро:mother']);
  });
  it('у повну сім’ю третього партнера не додаємо', () => {
    const r = add(frozen(stressFamily()), { kind: 'spouse', of: 'mama', adopt: 'u-batky' }, who('Новий'));
    expect(r.tree.unions['u-batky']!.partners).toEqual(['tato', 'mama']);
    expect(unions(indexTree(r.tree), 'mama')).toHaveLength(3);
  });
  it('брат лише по батькові (E01-REQ-02): спільний один, підпис з обох боків', () => {
    const s = frozen(stressFamily()), r = add(s, { kind: 'sibling', of: 'me', shared: 'tato' }, who('Рома'));
    expect(parentsOf(r.tree, r.id)).toEqual(['Іван']);
    const ix = indexTree(r.tree);
    expect(siblings(ix, 'me').find((x) => x.id === r.id)).toEqual({ id: r.id, half: 'father' });
    expect(siblings(ix, r.id).find((x) => x.id === 'me')).toEqual({ id: 'me', half: 'father' });
    expect(siblings(ix, 'po-mami').some((x) => x.id === r.id)).toBe(false);
  });
  it('дитина в шлюбі має обох батьків, а чоловік усиновленої лишає зв’язок прийомним', () => {
    const s = frozen(stressFamily()), r = add(s, { kind: 'child', of: 'me', union: 'u-mii' }, who('Донька', 'f'));
    expect(parentsOf(r.tree, r.id)).toEqual(['Олена', 'Павло']);
    const b = build('m');
    b.person('m', 'f'); b.person('ridna', 'f'); b.person('pryiomna', 'f');
    b.family('u', ['m'], ['ridna']); b.link('pryiomna', 'm', 'u', 'adopted');
    const j = add(frozen(b.tree), { kind: 'spouse', of: 'm', adopt: 'u' }, who('Чоловік'));
    const types = Object.values(j.tree.links).filter((l) => l.parent === j.id).map((l) => [l.child, l.type]);
    expect(types.sort()).toEqual([['pryiomna', 'adopted'], ['ridna', 'birth']]);
  });
  it('рідна мати для всиновленої дитини не стає дружиною прийомного батька', () => {
    const b = build('d');
    b.person('d', 'f'); b.person('pt', 'm'); b.family('u', ['pt'], ['d'], undefined, 'adopted');
    const r = add(frozen(b.tree), { kind: 'mother', of: 'd' }, who('Рідна', 'f'));
    expect(r.tree.unions.u!.partners).toEqual(['pt']);
    expect(parentsOf(r.tree, 'd')).toEqual(['Рідна']);
  });
  it('ступінь доведеності нового родича переходить на зв’язок', () => {
    const t = start(), r = add(t, { kind: 'mother', of: t.me }, who('М', 'f', { status: 'hypothesis' }));
    expect(Object.values(r.tree.links).map((l) => l.status)).toEqual(['hypothesis']);
  });
  it('безіменну людину можна додати (E01-REQ-02)', () => {
    const t = start(), r = add(t, { kind: 'mother', of: t.me }, { sex: 'u', name: { given: '  ' }, status: 'family' });
    expect(face(indexTree(r.tree), r.id)).toMatchObject({ name: {}, status: 'family' });
  });
});

describe('«Це вона»: родичем стає людина, яка вже є (E01-REQ-06, D-5)', () => {
  const s = frozen(stressFamily());
  const shape = (t: Tree) => [Object.keys(t.unions).length, Object.keys(t.links).length];
  it('той, хто вже є цим родичем, — жодної зміни', () => {
    for (const [a, id] of [
      [{ kind: 'father', of: 'me' }, 'tato'], [{ kind: 'mother', of: 'tato' }, 'baba'], [{ kind: 'sibling', of: 'me' }, 'brat'], [{ kind: 'spouse', of: 'me' }, 'cholovik'],
      [{ kind: 'child', of: 'me', union: 'u-mii' }, 'syn'], [{ kind: 'child', of: 'me' }, 'syn'], [{ kind: 'sibling', of: 'me', shared: 'tato' }, 'po-tatu'],
    ] as [Add, Id][]) expect(addRelative(s, a, id, '').change.ops, `${a.kind} ${id}`).toEqual([]);
  });
  it('батько, який уже є чоловіком мами, — один шлюб, а не два', () => {
    let t = start(); const me = t.me;
    const m = add(t, { kind: 'mother', of: me }, who('Мати', 'f')); t = m.tree;
    const h = add(t, { kind: 'spouse', of: m.id }, who('Чоловік')); t = apply(h.tree, setMarriage(h.tree, unions(indexTree(h.tree), h.id)[0]!.id, parseDate('1980'), '', ''));
    expect(Object.keys(t.unions)).toHaveLength(2);
    const r = add(t, { kind: 'father', of: me }, h.id), ix = indexTree(r.tree);
    expect(parentsOf(r.tree, me)).toEqual(['Мати', 'Чоловік']);
    expect(unions(ix, m.id)).toHaveLength(1);
    expect(mainClaim(ix, unions(ix, m.id)[0]!.id, 'marriage')?.date?.text).toBe('1980');
  });
  it('брат, у якого батьки вже відомі, приводить до них і мене з моїми братами', () => {
    const b = build('me');
    for (const x of ['me', 'mii-brat', 'tato', 'mama', 'brat', 'sestra']) b.person(x, 'm');
    b.family('u0', [], ['me', 'mii-brat']); b.family('u1', ['tato', 'mama'], ['brat', 'sestra']);
    const t = frozen(b.tree);
    for (const r of [add(t, { kind: 'sibling', of: 'me' }, 'brat'), add(t, { kind: 'sibling', of: 'brat' }, 'me'), add(t, { kind: 'child', of: 'tato', union: 'u1' }, 'me')]) {
      for (const x of ['me', 'mii-brat', 'brat', 'sestra']) { expect(parentsOf(r.tree, x)).toEqual(['mama', 'tato']); expect(sibsOf(r.tree, x)).toHaveLength(3); }
      expect(shape(r.tree)).toEqual([1, 8]);
    }
  });
  it('дві людини без батьків стають братами, а дитина приводить своїх братів до батька', () => {
    const b = build('a'); for (const x of ['a', 'b', 'c', 'p']) b.person(x, 'm');
    b.family('u', [], ['b', 'c']);
    const one = add(frozen(b.tree), { kind: 'sibling', of: 'a' }, 'b');
    expect(sibsOf(one.tree, 'a')).toEqual(['b', 'c']);
    expect(sibsOf(one.tree, 'c')).toEqual(['a', 'b']);
    const two = add(frozen(b.tree), { kind: 'child', of: 'p' }, 'b');
    for (const x of ['b', 'c']) expect(parentsOf(two.tree, x)).toEqual(['p']);
  });
  it('людина з іншими відомими батьками не отримує третього', () => {
    const before = structuredClone(s);
    for (const [a, id] of [[{ kind: 'child', of: 'chuzha' }, 'me'], [{ kind: 'father', of: 'me' }, 'chuzha'], [{ kind: 'sibling', of: 'me' }, 'po-tatu'], [{ kind: 'child', of: 'cholovik', union: 'u-mii' }, 'nevidomo']] as [Add, Id][])
      expect(() => addRelative(s, a, id, ''), `${a.kind} ${id}`).toThrow(ParentsError);
    expect(new ParentsError()).toBeInstanceOf(LoopError); // форма вже вміє показати відмову
    expect(s).toEqual(before);
  });
  it('коло й одруження із собою — відмова (E01-REQ-07, D-1)', () => {
    for (const [a, id] of [
      [{ kind: 'father', of: 'korin' }, 'me'], [{ kind: 'father', of: 'korin' }, 'syn'], [{ kind: 'child', of: 'me' }, 'baba'], [{ kind: 'father', of: 'chuzha' }, 'chuzha'], [{ kind: 'spouse', of: 'me' }, 'me'],
      [{ kind: 'sibling', of: 'tato' }, 'me'], [{ kind: 'sibling', of: 'me' }, 'baba'], [{ kind: 'spouse', of: 'baba', adopt: 'u-baba' }, 'd01'],
    ] as [Add, Id][]) expect(() => addRelative(s, a, id, ''), `${a.kind} ${id}`).toThrow(LoopError);
  });
});

describe('діти без другого з батьків (E01-REQ-02)', () => {
  it('додані поспіль — одна сім’я, а чоловік потім стає батьком обом', () => {
    const t = start(), a = add(t, { kind: 'child', of: t.me }, who('Перша', 'f')), b = add(a.tree, { kind: 'child', of: t.me }, who('Друга', 'f'));
    const us = unions(indexTree(b.tree), t.me);
    expect(us).toHaveLength(1);
    expect(sibsOf(b.tree, a.id)).toEqual(['Друга']);
    const c = add(b.tree, { kind: 'spouse', of: t.me, adopt: us[0]!.id }, who('Чоловік'));
    expect([parentsOf(c.tree, a.id), parentsOf(c.tree, b.id)]).toEqual([['Чоловік', 'Я'], ['Чоловік', 'Я']]);
  });
  it('людина з дерева теж іде до них, разом зі своїми братами', () => {
    const b = build('p');
    for (const x of ['p', 'a', 'x', 'brat', 'mama', 'syn']) b.person(x, x === 'mama' ? 'f' : 'm');
    b.family('u1', ['p'], ['a']); b.family('u2', [], ['x', 'brat']); b.family('u3', ['mama'], ['syn']);
    const t = frozen(b.tree), r = add(t, { kind: 'child', of: 'p' }, 'x').tree;
    expect(unions(indexTree(r), 'p').map((u) => u.id)).toEqual(['u1']);
    expect(childrenOfUnion(indexTree(r), 'u1').sort()).toEqual(['a', 'brat', 'x']);
    // А в кого відома мати — той не брат по обох: батько приєднується до його матері
    const q = add(t, { kind: 'child', of: 'p' }, 'syn').tree, ix = indexTree(q);
    expect(mainParents(ix, 'syn').map((l) => l.parent).sort()).toEqual(['mama', 'p']);
    expect(siblings(ix, 'syn')).toEqual([{ id: 'a', half: 'father' }]);
  });
  it('відомий шлюб не вгадуємо: без union дитина має лише цю людину', () => {
    const s = frozen(stressFamily()), r = add(s, { kind: 'child', of: 'me' }, who('Т'));
    expect(mainParents(indexTree(r.tree), r.id).map((l) => l.parent)).toEqual(['me']);
    expect(r.tree.unions['u-mii']).toEqual(s.unions['u-mii']);
  });
});

describe('редагування (INV-3, INV-9)', () => {
  const s = frozen(stressFamily());
  const as = (id: Id, p: Partial<PersonInput> = {}): PersonInput => {
    const ix = indexTree(s), f = face(ix, id);
    return { sex: f.person.sex, name: f.name, maiden: f.maiden, birth: f.birth?.date, birthPlace: f.birth?.place, death: f.death?.date, deathPlace: f.death?.place, living: f.person.living, status: f.status, ...p };
  };
  it('збереження без змін нічого не міняє', () => {
    for (const id of ['me', 'mama', 'diadko', 'bezimenna']) expect(editPerson(s, id, as(id), '').ops, id).toEqual([]);
  });
  it('факт із документом не переписується: нова версія стає поруч', () => {
    const t = applyChangeSet(s, preferClaim(s, 'pradid-birth-2', ''));
    const n = apply(t, editPerson(t, 'pradid', as('pradid', { birth: parseDate('1904'), birthPlace: undefined }), ''));
    const birth = claimsOf(indexTree(n), 'pradid', 'birth');
    expect(birth[0]).toMatchObject({ date: { text: '1904' }, preferred: true, status: 'family' });
    expect(birth.slice(1).map((c) => [c.date?.text, c.preferred]).sort()).toEqual([['15.03.1903', false], ['бл. 1905', false]]);
    expect(n.claims['pradid-birth-2']).toMatchObject({ place: 'Ясенова Гора', status: 'confirmed' });
    expect(n.citations['c-metryka']).toEqual(s.citations['c-metryka']);
  });
  it('правка прізвища не чіпає тексту в даті народження й не знецінює документ', () => {
    const t = stressFamily();
    t.claims['mama-birth']!.text = 'вдома, у бабиній хаті';
    t.claims['pradid-birth-2'] = { ...t.claims['pradid-birth-2']!, text: 'охрестили 17-го', preferred: true };
    t.claims['pradid-birth']!.preferred = false;
    frozen(t);
    const m = apply(t, editPerson(t, 'mama', { ...as('mama'), name: { surname: 'Лис', given: 'Марія' } }, ''));
    expect(m.claims['mama-birth']).toEqual(t.claims['mama-birth']);
    const b = t.claims['pradid-birth-2']!;
    const p = apply(t, editPerson(t, 'pradid', { ...as('pradid'), birth: b.date, birthPlace: b.place, name: { given: 'Гнат' } }, ''));
    expect(p.claims['pradid-birth-2']).toEqual(b);
    expect(claimsOf(indexTree(p), 'pradid', 'birth')).toHaveLength(2);
    const d = apply(t, editPerson(t, 'mama', { ...as('mama'), birth: parseDate('1961') }, ''));
    expect(d.claims['mama-birth']).toMatchObject({ date: { text: '1961' }, text: 'вдома, у бабиній хаті' });
  });
  it('дата зі словами, межі якої відомі із запису, не стає новою версією від збереження форми (INV-9)', () => {
    const t = stressFamily(), date = { text: '15.03.1903 за старим календарем', from: '1903-03-28', to: '1903-03-28' };
    t.persons.pradid!.living = false;
    t.claims['pradid-birth-2'] = { ...t.claims['pradid-birth-2']!, date, preferred: true }; t.claims['pradid-birth']!.preferred = false;
    frozen(t);
    const b = t.claims['pradid-birth-2']!, form = { ...as('pradid'), living: false, birth: parseDate(date.text), birthPlace: b.place };
    expect(form.birth).toEqual({ text: date.text }); // сама форма меж не знає
    expect(editPerson(t, 'pradid', form, '').ops).toEqual([]);
    // Змінили лише місце — межі дати лишаються
    const n = apply(t, editPerson(t, 'pradid', { ...form, birthPlace: 'Вербівка' }, ''));
    expect(mainClaim(indexTree(n), 'pradid', 'birth')).toMatchObject({ place: 'Вербівка', date });
    expect(n.claims['pradid-birth-2']).toMatchObject({ place: b.place, date, preferred: false });
  });
  it('смерть робить людину неживою, самі пробіли — ні', () => {
    const t = start();
    expect(apply(t, editPerson(t, t.me, who('Я', 'f', { deathPlace: 'Вербівка' }), '')).persons[t.me]!.living).toBe(false);
    expect(apply(t, editPerson(t, t.me, who('Я', 'f', { deathPlace: '   ', living: true }), '')).persons[t.me]!.living).toBe(true);
  });
  it('відхилену людину можна правити без другого імені', () => {
    const t = apply(s, setStatus(s, 'korin', 'rejected', '')), n = apply(t, editPerson(t, 'korin', who('Лука', 'm', { status: 'family' }), ''));
    expect(claimsOf(indexTree(n), 'korin', 'name')).toHaveLength(1);
    expect(face(indexTree(n), 'korin')).toMatchObject({ name: { given: 'Лука', surname: 'Гай' }, status: 'family' });
    expect(face(indexTree(apply(t, setStatus(t, 'korin', 'confirmed', ''))), 'korin').status).toBe('confirmed');
  });
  it('зайві пробіли прибирає, нотатку лишає з рядками, задовге обрізає так, щоб дерево читалося (S-4)', () => {
    const t = start(), long = 'я'.repeat(LIMITS.short + 50);
    const n = apply(t, editPerson(t, t.me, { sex: 'f', name: { given: '  Анна   Марія ', surname: long }, birth: parseDate(long), birthPlace: long, origin: long, note: ' раз\n\nдва ', status: 'family' }, ''));
    const ix = indexTree(n), f = face(ix, t.me);
    expect(f.name.given).toBe('Анна Марія');
    expect(mainClaim(ix, t.me, 'note')?.text).toBe('раз\n\nдва');
    for (const x of [f.name.surname, f.birth?.date?.text, f.birth?.place, mainClaim(ix, t.me, 'name')?.origin]) expect(x).toHaveLength(LIMITS.short);
  });
  it('змінили лише джерело: воно міняється в імені та фактах, записаних разом із ним, а чужі джерела лишаються', () => {
    const t0 = start(), birth = parseDate('1950'), input = { sex: 'f' as const, name: { given: 'Анна' }, birth, status: 'family' as const };
    const t1 = apply(t0, editPerson(t0, t0.me, { ...input, name: { given: 'Анна Марія' }, origin: 'бабуся' }, ''));
    const from = (t: Tree, k: 'name' | 'birth') => mainClaim(indexTree(t), t.me, k)?.origin;
    expect([from(t1, 'name'), from(t1, 'birth')]).toEqual(['бабуся', 'бабуся']);
    const next = { ...input, name: { given: 'Анна Марія' }, origin: 'знаю сама' }, t2 = apply(t1, editPerson(t1, t1.me, next, ''));
    expect([from(t2, 'name'), from(t2, 'birth')]).toEqual(['знаю сама', 'знаю сама']);
    const b = mainClaim(indexTree(t1), t1.me, 'birth')!, other = { ...t1, claims: { ...t1.claims, [b.id]: { ...b, origin: 'паспорт' } } };
    const t3 = apply(other, editPerson(other, other.me, next, ''));
    expect([from(t3, 'name'), from(t3, 'birth')]).toEqual(['знаю сама', 'паспорт']);
    expect(editPerson(t2, t2.me, next, '').ops, 'без змін нема чого записувати').toEqual([]);
  });
});

describe('видалення (D-6)', () => {
  const s = frozen(stressFamily());
  it('спершу показує, що зникне', () => {
    expect(removalImpact(s, 'pradid')).toEqual({ facts: 3, materials: 1, orphans: [], keeps: true, lost: [] });
    expect(removalImpact(s, 'diadko')).toMatchObject({ facts: 2, orphans: [] });
    expect(removalImpact(s, 'baba')).toMatchObject({ keeps: false, orphans: ['diadko', 'tato'] });
  });
  it('називає всіх, хто втратить зв’язок зі мною, і лише їх (INV-2)', () => {
    const kin = (t: Tree) => { const { place } = kinship(indexTree(t)); return Object.keys(t.persons).filter((x) => place.get(x)!.kin.type !== 'none'); };
    let some = 0;
    for (const id of Object.keys(s.persons)) {
      if (id === s.me) continue;
      const { lost, keeps } = removalImpact(s, id), left = kin(apply(s, removePerson(s, id, '')));
      expect(lost, id).toEqual(kin(s).filter((x) => x !== id && !left.includes(x)).sort());
      if (keeps) expect(lost, id).toEqual([]);
      some += lost.length;
    }
    expect(some).toBeGreaterThan(0);
    expect(removalImpact(s, 'chuzha').lost).toEqual([]); // і доти ні з ким не пов’язана
    expect(removalImpact(s, s.me)).toMatchObject({ keeps: true, lost: [] });
    // Я — син — його дружина — її мати: без дружини мати нічия, без тата дід лишився б нічий, якби місця не берегли
    const b = build('ya');
    for (const x of ['ya', 'syn', 'teshcha', 'nevistka'] as const) b.person(x, x === 'ya' || x === 'syn' ? 'm' : 'f');
    b.family('u1', ['ya'], ['syn']); b.family('u2', ['syn', 'nevistka'], []); b.family('u3', ['teshcha'], ['nevistka']);
    expect(removalImpact(b.tree, 'nevistka')).toMatchObject({ keeps: false, lost: ['teshcha'] });
    expect(removalImpact(b.tree, 'syn')).toMatchObject({ keeps: false, lost: ['nevistka', 'teshcha'] });
  });
  it('людина між поколіннями лишає порожнє місце: рід над нею не відпадає (INV-2, D-6)', () => {
    const t = apply(s, removePerson(s, 'did', '')), ix = indexTree(t);
    expect(removalImpact(s, 'did').keeps).toBe(true);
    expect(t.persons.did).toEqual({ id: 'did', sex: 'm' });
    expect(Object.values(t.claims).filter((c) => c.subject === 'did')).toEqual([]);
    expect(face(ix, 'did').name).toEqual({});
    expect([t.links, t.unions]).toEqual([s.links, s.unions]);
    expect(kinship(ix).place.get('pradid')).toEqual(kinship(indexTree(s)).place.get('pradid'));
    // Ім'я можна записати знову
    const again = apply(t, editPerson(t, 'did', who('Опанас'), ''));
    expect(face(indexTree(again), 'did').name.given).toBe('Опанас');
    // Порожнє місце прибирати вже нема чого
    expect(removePerson(t, 'did', '').ops).toEqual([]);
  });
  it('з порожнього місця зникає все, що казало, хто це був; чуже лишається', () => {
    const with_ = stressFamily();
    with_.persons.pradid!.living = false;
    for (const [id, kind] of [['x1', 'service'], ['x2', 'note'], ['x3', 'variant'], ['x4', 'maiden']] as const) with_.claims[id] = { id, subject: 'pradid', kind, status: 'family', preferred: true, text: 'слова', name: { surname: 'Гай' } };
    const t = apply(frozen(with_), removePerson(with_, 'pradid', ''));
    expect(t.persons.pradid).toEqual({ id: 'pradid', sex: 'm' });
    expect(Object.values(t.claims).filter((c) => c.subject === 'pradid')).toEqual([]);
    expect(t.citations).toEqual({});
    expect(t.materials.metryka!.people).toEqual(['korin']);
    expect(t.proposals.znakhidka!.items.map((i) => i.id)).toEqual(['z-variant']);
    for (const c of Object.values(with_.claims)) if (c.subject !== 'pradid') expect(t.claims[c.id]).toEqual(c);
  });
  it('рід — це й брати без відомих батьків; лише вгору або лише вниз — видаляємо зовсім', () => {
    const b = build('d1');
    for (const x of ['x', 'brat', 'd1', 'd2', 'samotnii']) b.person(x, 'm');
    b.family('u1', [], ['x', 'brat']); b.family('u2', ['x'], ['d1', 'd2']);
    const t = frozen(b.tree);
    expect(removalImpact(t, 'x')).toMatchObject({ keeps: true, orphans: [], lost: [] });
    expect(apply(t, removePerson(t, 'x', '')).links).toEqual(t.links);
    expect(removalImpact(t, 'brat')).toMatchObject({ keeps: false });
    expect(apply(t, removePerson(t, 'brat', '')).persons.brat).toBeUndefined();
    const no = apply(t, removePerson(t, 'brat', '')); // тепер над «x» нікого
    expect(removalImpact(no, 'x')).toMatchObject({ keeps: false, orphans: ['d1', 'd2'] });
    expect(apply(no, removePerson(no, 'x', '')).persons.x).toBeUndefined();
  });
  it('діти без батьків лишаються братами й сестрами, а новий батько знову спільний', () => {
    const t = apply(s, removePerson(s, 'baba', '')), ix = indexTree(t);
    expect(siblings(ix, 'tato').map((x) => x.id)).toEqual(['diadko']);
    expect(homeUnion(ix, 'tato')).toMatchObject({ id: 'u-baba', partners: [] });
    const r = add(t, { kind: 'father', of: 'diadko' }, who('Дід'));
    expect(parentsOf(r.tree, 'tato')).toEqual(['Дід']);
  });
  it('єдина дитина, порожній шлюб, факти, матеріали й знахідки прибираються без хвостів', () => {
    const t = apply(s, removePerson(s, 'pradid', ''));
    const u = apply(t, removePerson(t, 'korin', ''));
    expect(u.proposals).toEqual({});
    const w = apply(s, removePerson(s, 'tretia', ''));
    expect(w.unions['u-tato-3']!.partners).toEqual(['tato']);
    const v = apply(w, removePerson(w, 'po-tatu-2', ''));
    expect(v.unions['u-tato-3']).toBeUndefined();
  });
  it('видалення однієї людини не чіпає чужих сімей', () => {
    const t = apply(s, removePerson(s, 'chuzha', ''));
    expect(t.unions).toEqual(s.unions);
    expect(t.links).toEqual(s.links);
  });
  it('всиновлені без прийомного батька лишаються всиновленими', () => {
    const b = build('x');
    for (const x of ['x', 'y', 'p']) b.person(x, 'm');
    b.family('u', ['p'], ['x', 'y'], undefined, 'adopted');
    const t = apply(frozen(b.tree), removePerson(b.tree, 'p', ''));
    expect(Object.values(t.links).map((l) => [l.parent, l.type])).toEqual([[null, 'adopted'], [null, 'adopted']]);
  });
  it('себе видалити не можна', () => expect(() => removePerson(s, 'me', '')).toThrow('me'));
});

describe('знахідки (E01-REQ-09, A-8)', () => {
  const s = frozen(stressFamily());
  const item = (t: Tree, id: string): ProposalItem => t.proposals.znakhidka!.items.find((i) => i.id === id)!;
  it('інша дата питає, котра головна; обидві лишаються', () => {
    const ix = indexTree(s), i = item(s, 'z-death');
    expect(rival(ix, i)?.id).toBe('pradid-death');
    for (const main of [true, false]) {
      const n = apply(s, decide(s, 'znakhidka', 'z-death', 'accepted', '', main)), d = claimsOf(indexTree(n), 'pradid', 'death');
      expect(d.map((c) => c.date?.text)).toEqual(main ? ['1961', '1960'] : ['1960', '1961']);
      expect(d.filter((c) => c.preferred)).toHaveLength(1);
      const got = d.find((c) => c.date?.text === '1961')!;
      expect(got.status).toBe('confirmed');
      expect(Object.values(n.citations).find((c) => c.claim === got.id)).toMatchObject({ material: 'metryka', quote: 'умер 1961' });
      expect(item(n, 'z-death').state).toBe('accepted');
    }
  });
  it('та сама дата, записана інакше, — не суперечність; усна версія дістає доказ, а не двійника', () => {
    const t = stressFamily();
    t.claims['pradid-death'] = { ...t.claims['pradid-death']!, date: { text: 'березень 1960', from: '1960-03-01', to: '1960-03-31' }, place: 'Вербівка', text: 'від тифу' };
    t.proposals.znakhidka!.items[0]!.date = parseDate('03.1960')!;
    frozen(t);
    expect(rival(indexTree(t), item(t, 'z-death'))).toBeUndefined();
    const n = apply(t, decide(t, 'znakhidka', 'z-death', 'accepted', '')), d = claimsOf(indexTree(n), 'pradid', 'death');
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ status: 'confirmed', place: 'Вербівка', text: 'від тифу', preferred: true });
  });
  it('другий документ про те саме додає доказ, а не ще одну версію', () => {
    const t = stressFamily();
    t.proposals.znakhidka!.items[0] = { ...t.proposals.znakhidka!.items[0]!, kind: 'birth', date: parseDate('15.03.1903')! };
    t.claims['pradid-birth-2']!.preferred = true; t.claims['pradid-birth']!.preferred = false;
    frozen(t);
    const n = apply(t, decide(t, 'znakhidka', 'z-death', 'accepted', ''));
    expect(claimsOf(indexTree(n), 'pradid', 'birth')).toHaveLength(2);
    expect(indexTree(n).citations.get('pradid-birth-2')).toHaveLength(2);
  });
  it('варіант прізвища накопичується, відхилене в дерево не йде, прийняте вдруге не подвоюється', () => {
    const n = apply(s, decide(s, 'znakhidka', 'z-variant', 'accepted', ''));
    expect(claimsOf(indexTree(n), 'korin', 'variant')).toHaveLength(1);
    expect(face(indexTree(n), 'korin').status).toBe('confirmed');
    expect(decide(n, 'znakhidka', 'z-variant', 'accepted', '').ops).toEqual([]);
    expect(decide(s, 'znakhidka', 'z-variant', 'rejected', '').ops.map((o) => o.table)).toEqual(['proposals']);
  });
  it('пропозиція знає, що дерево змінилося', () => {
    const ix = indexTree(s);
    expect(currentText(ix, item(s, 'z-death'))).toBe('1960');
    expect(isStale(ix, item(s, 'z-death'))).toBe(false);
    const n = apply(s, editPerson(s, 'pradid', who('Гнат', 'm', { death: parseDate('1959') }), ''));
    expect(isStale(indexTree(n), item(n, 'z-death'))).toBe(true);
    expect(isStale(indexTree(n), { ...item(n, 'z-death'), state: 'rejected' })).toBe(false);
  });
  it('прибраний матеріал забирає цитати й знахідки, а факти лишає', () => {
    const n = apply(s, removeMaterial(s, 'metryka', ''));
    expect([n.materials, n.citations, n.proposals]).toEqual([{}, {}, {}]);
    expect(n.claims).toEqual(s.claims);
  });
});

describe('випадкова робота з деревом (INV-6, D-1, D-6)', () => {
  /** Одна випадкова дія, як її може скласти форма. */
  function step(t: Tree, r: ReturnType<typeof dice>, n: number): ChangeSet | null {
    const ids = Object.keys(t.persons), of = r.pick(ids), ix = indexTree(t), us = unions(ix, of);
    const p = who(`Л${n}`, r.pick(['m', 'f', 'u'] as const), { ...(r.next() < 0.5 ? { birth: parseDate(String(1850 + r.int(170))) } : {}), ...(r.next() < 0.2 ? { death: parseDate('до 2000') } : {}), status: r.pick(['family', 'hypothesis', 'candidate'] as const) });
    const w = r.next() < 0.3 ? r.pick(ids) : p, parents = mainParents(ix, of).map((l) => l.parent!);
    try {
      switch (r.int(12)) {
        case 0: case 1: return addRelative(t, { kind: r.pick(['father', 'mother'] as const), of }, w, '').change;
        case 2: case 3: return addRelative(t, { kind: 'sibling', of, ...(parents.length === 2 && r.next() < 0.4 ? { shared: r.pick(parents) } : {}) }, w, '').change;
        case 4: case 5: { const lone = us.find((u) => u.partners.length === 1); return addRelative(t, { kind: 'spouse', of, ...(lone && r.next() < 0.7 ? { adopt: lone.id } : {}) }, w, '').change; }
        case 6: case 7: return addRelative(t, { kind: 'child', of, ...(us.length ? { union: r.pick(us).id } : {}) }, w, '').change;
        case 8: return of === t.me ? null : removePerson(t, of, '');
        case 9: return editPerson(t, of, p, '');
        case 10: return us.length ? setMarriage(t, r.pick(us).id, parseDate(String(1880 + r.int(140))), '', '') : setStatus(t, of, 'confirmed', '');
        default: return addMaterial(t, { type: 'other', title: `М${n}`, checked: false, people: [of] }, '');
      }
    } catch (e) { expect(e).toBeInstanceOf(LoopError); return null; }
  }
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('сто дій поспіль (%i): дерево ціле, без кіл, і повертається до початку', (seed) => {
    const r = dice(seed * 7919), t0 = seed % 2 ? start() : frozen(stressFamily());
    let t = t0; const done: ChangeSet[] = [];
    for (let n = 0; n < 100; n++) {
      const cs = step(t, r, n);
      if (!cs) continue;
      const next = applyChangeSet(t, cs);
      expect(broken(next), `дія ${n}`).toBeUndefined();
      expect(applyChangeSet(next, invert(cs))).toEqual(t);
      t = next; done.push(cs);
      const ix = indexTree(t);
      expect(hasLoop(ix)).toBe(false);
      for (const id of Object.keys(t.persons)) {
        const birth = (ix.parents.get(id) ?? []).filter((l) => l.type === 'birth');
        expect(birth.length, `${id}, дія ${n}`).toBeLessThanOrEqual(2);
        expect(new Set(birth.map((l) => l.union)).size, `${id}, дія ${n}`).toBeLessThanOrEqual(1);
        for (const s of siblings(ix, id)) expect(siblings(ix, s.id).find((x) => x.id === id)?.half, `${id}–${s.id}`).toBe(s.half);
      }
      for (const u of Object.values(t.unions)) expect(u.partners.length + childrenOfUnion(ix, u.id).length, `${u.id}, дія ${n}`).toBeGreaterThan(0);
      const pairs = Object.values(t.unions).filter((u) => u.partners.length === 2).map((u) => [...u.partners].sort().join());
      expect(new Set(pairs).size, `двічі той самий шлюб, дія ${n}`).toBe(pairs.length);
    }
    const ix = indexTree(t), { place } = kinship(ix);
    expect(place.size).toBe(Object.keys(t.persons).length);
    layout(buildNodes(ix, t.me, { isOpen: () => true }), { cardW: 1, gapX: 1, gapY: 1, pad: 1, height: () => 10 });
    expect(done.length).toBeGreaterThan(50);
    for (const cs of done.reverse()) t = applyChangeSet(t, invert(cs));
    expect(t).toEqual(t0);
  }, 30_000); // тут важлива цілість, а не швидкість: на завантаженій машині стандартних 5 с замало
  it('додавання в дереві на 2000 людей швидке (E01-REQ-13)', () => {
    const t = syntheticTree(2000), ix = indexTree(t), top = [...kinship(ix).path.keys()].find((x) => !ix.parents.has(x))!;
    const began = performance.now(), r = addRelative(t, { kind: 'father', of: top }, who('Т'), '');
    applyChangeSet(t, r.change);
    const second = addRelative(t, { kind: 'child', of: 'p1', union: 'u-p0' }, who('Д'), '');
    applyChangeSet(t, second.change);
    expect(performance.now() - began).toBeLessThan(200);
  });
});
