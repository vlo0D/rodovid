import { describe, expect, it } from 'vitest';
import { build, shuffled, stressFamily, syntheticTree } from './fixtures';
import { ancestors, children, childrenOfUnion, claimsOf, face, homeUnion, indexTree, isLiving, mainParents, otherParents, search, siblings, similar, unions, wouldLoop } from './tree';
import type { Status } from './types';

const tree = stressFamily(), ix = indexTree(tree);
const parents = (id: string) => mainParents(ix, id).map((l) => l.parent);
const sibs = (id: string, i = ix) => siblings(i, id).map((s) => (s.half ? `${s.id}:${s.half}` : s.id));

describe('складні родини (V-7)', () => {
  it('три шлюби стоять за датою, без дати — останній', () => {
    expect(unions(ix, 'tato').map((u) => u.id)).toEqual(['u-tato-1', 'u-batky', 'u-tato-3']);
  });
  it('шлюб із нерозпізнаною датою стоїть за віком дітей', () => {
    const b = build('a');
    for (const x of ['a', 'w1', 'w2', 'k1', 'k2']) b.person(x, x === 'a' ? 'm' : 'f', x, x === 'k1' ? { birth: '1920' } : x === 'k2' ? { birth: '1950' } : {});
    b.family('u1', ['a', 'w1'], ['k1'], 'перед війною');
    b.family('u2', ['a', 'w2'], ['k2'], '1949');
    expect(unions(indexTree(b.tree), 'a').map((u) => u.id)).toEqual(['u1', 'u2']);
  });
  it('зведені брати й сестри підписані з обох боків', () => {
    expect(sibs('me')).toEqual(['po-tatu:father', 'po-mami:mother', 'brat', 'sestra', 'po-tatu-2:father']);
    expect(sibs('po-tatu')).toEqual(['brat:father', 'me:father', 'sestra:father', 'po-tatu-2:father']);
    expect(sibs('po-mami')).toEqual(['brat:mother', 'me:mother', 'sestra:mother']);
  });
  it('у дядька й тата відома лише мати — вони рідні, а відхилений батько не рахується', () => {
    expect(parents('tato')).toEqual(['baba']);
    expect(sibs('tato')).toEqual(['diadko']);
    expect(otherParents(ix, 'tato')).toEqual([]);
    expect(children(ix, 'ne-toi')).toEqual([]);
  });
  it('рідні батьки головні, прийомні окремо; самі прийомні — теж батьки', () => {
    expect(parents('prababa')).toEqual(['ridnyi', 'ridna']);
    expect(homeUnion(ix, 'prababa')?.id).toBe('u-ridni');
    expect(otherParents(ix, 'prababa').map((l) => l.parent).sort()).toEqual(['pryimachka', 'pryimak']);
    const b = build('d');
    for (const x of ['d', 'm', 'f'] as const) b.person(x, x === 'd' ? 'f' : x);
    b.family('u', ['f', 'm'], ['d'], undefined, 'adopted');
    expect(mainParents(indexTree(b.tree), 'd').map((l) => l.parent)).toEqual(['m', 'f']);
  });
  it('третій «батько» не витісняє матір і показаний окремо', () => {
    const b = build('d');
    b.person('d', 'f'); b.person('b1', 'm'); b.person('b0', 'm'); b.person('mm', 'f');
    b.family('u2', ['b1', 'mm'], ['d']);
    b.tree.unions.u1 = { id: 'u1', partners: ['b0'], status: 'candidate' };
    b.link('d', 'b0', 'u1', 'birth', 'candidate');
    const i = indexTree(b.tree);
    expect(mainParents(i, 'd').map((l) => l.parent)).toEqual(['b1', 'mm']);
    expect(otherParents(i, 'd').map((l) => l.parent)).toEqual(['b0']);
  });
  it('та сама мати, записана двічі, не займає місце батька', () => {
    const b = build('d');
    b.person('d', 'f'); b.person('mm', 'f');
    b.family('u1', ['mm'], ['d']); b.family('u2', ['mm'], ['d']);
    expect(mainParents(indexTree(b.tree), 'd')).toHaveLength(1);
  });
  it('пара однієї статі й дитина обох', () => {
    expect(parents('dytyna')).toEqual(['partnerka', 'sestra']);
    expect(otherParents(ix, 'dytyna')).toEqual([]);
    expect(childrenOfUnion(ix, 'u-sestry')).toEqual(['dytyna']);
  });
  it('тринадцятеро дітей за віком, двоє однойменних — окремі люди', () => {
    expect(children(ix, 'diadko')).toHaveLength(13);
    expect(children(ix, 'diadko')[12]).toBe('d13');
    expect(sibs('did')).toEqual(['mariia-1', 'mariia-2']);
    expect(face(ix, 'mariia-1').name).toEqual(face(ix, 'mariia-2').name);
  });
  it('людина без імені має порожнє ім’я, а не помилку', () => {
    expect(face(ix, 'bezimenna')).toMatchObject({ name: {}, status: 'family' });
  });
  it('головна дата одна, інша версія поруч', () => {
    expect(face(ix, 'pradid').birth?.date?.text).toBe('бл. 1905');
    expect(claimsOf(ix, 'pradid', 'birth').map((c) => c.date?.text)).toEqual(['бл. 1905', '15.03.1903']);
  });
  it('відхилена людина не втрачає імені', () => {
    const t = stressFamily();
    t.claims['korin-name']!.status = 'rejected';
    expect(face(indexTree(t), 'korin')).toMatchObject({ name: { surname: 'Коваль' }, status: 'rejected' });
  });
  it('порядок записів у сховищі нічого не міняє (AD-12)', () => {
    const j = indexTree(shuffled(tree));
    for (const id of Object.keys(tree.persons)) {
      expect(siblings(j, id), id).toEqual(siblings(ix, id));
      expect(mainParents(j, id), id).toEqual(mainParents(ix, id));
      expect(otherParents(j, id), id).toEqual(otherParents(ix, id));
      expect(unions(j, id), id).toEqual(unions(ix, id));
      expect(homeUnion(j, id), id).toEqual(homeUnion(ix, id));
    }
  });
});

describe('кола (D-1, D-2)', () => {
  it('знаходить власного предка на будь-якій глибині', () => {
    expect(wouldLoop(ix, 'me', 'me')).toBe(true);
    expect(wouldLoop(ix, 'korin', 'me')).toBe(true);
    expect(wouldLoop(ix, 'ridna', 'syn')).toBe(true);
    expect(wouldLoop(ix, 'me', 'korin')).toBe(false);
    expect(wouldLoop(ix, 'chuzha', 'me')).toBe(false);
  });
  it('обхід дерева, у якому коло вже є, закінчується', () => {
    const b = build('a');
    b.person('a', 'f'); b.person('b', 'm'); b.person('c', 'f');
    b.family('u1', ['b'], ['a']); b.family('u2', ['c'], ['b']); b.family('u3', ['a'], ['c']);
    const i = indexTree(b.tree);
    expect([...ancestors(i, 'a')]).toEqual([['a', 0], ['b', 1], ['c', 2]]);
    for (const id of ['a', 'b', 'c']) expect(isLiving(i, id, 2026)).toBe(true);
  });
});

describe('живі (INV-4, P-11)', () => {
  const now = 2026;
  /** p — людина без дат, решта залежить від випадку. */
  const living = (f: (b: ReturnType<typeof build>) => void, w: Parameters<ReturnType<typeof build>['person']>[3] = {}) => {
    const b = build('p');
    b.person('p', 'f', 'p', w); f(b);
    return isLiving(indexTree(b.tree), 'p', now);
  };
  const none = () => {};
  it('без жодної дати людина вважається живою', () => expect(living(none)).toBe(true));
  it('народжена менш як 110 років тому — жива, раніше — ні', () => {
    expect(living(none, { birth: '1950' })).toBe(true);
    expect(living(none, { birth: '1917' })).toBe(true);
    expect(living(none, { birth: '1915' })).toBe(false);
    expect(living(none, { birth: '1890' })).toBe(false);
  });
  it('на межі: народженій наприкінці 1916-го ще може не бути 110', () => expect(living(none, { birth: '12.1916' })).toBe(true));
  it('неточна дата рахується за найпізнішою межею', () => {
    expect(living(none, { birth: '1910–1920' })).toBe(true);
    expect(living(none, { birth: 'до 1900' })).toBe(false);
    expect(living(none, { birth: 'після 1890' })).toBe(true);
    expect(living(none, { birth: 'перед війною' })).toBe(true);
  });
  it('відома смерть або «ні» — нежива; «так» — жива', () => {
    expect(living(none, { birth: '1950', death: '2001' })).toBe(false);
    expect(living(none, { death: 'не пам’ятаємо коли' })).toBe(false);
    expect(living(none, { living: false })).toBe(false);
    expect(living(none, { living: true })).toBe(true);
  });
  it.each<[Status, boolean]>([['confirmed', false], ['family', false], ['candidate', true], ['hypothesis', true], ['rejected', true]])('смерть зі ступенем %s', (status, alive) => {
    expect(living((b) => b.fact('p', 'death', { status, date: { text: '1999', from: '1999-01-01', to: '1999-12-31' } }), { birth: '1950' })).toBe(alive);
  });
  it('дата дитини чи онука доводить, що людина народилася давно', () => {
    expect(living((b) => { b.person('k', 'm', 'k', { birth: '1890' }); b.family('u', ['p'], ['k']); })).toBe(false);
    expect(living((b) => { b.person('k', 'm'); b.person('o', 'm', 'o', { birth: '1910' }); b.family('u', ['p'], ['k']); b.family('u2', ['k'], ['o']); })).toBe(false);
    expect(living((b) => { b.person('k', 'm', 'k', { birth: '1950' }); b.family('u', ['p'], ['k']); })).toBe(true);
  });
  it('давній шлюб і давня смерть чи народження батьків теж доводять', () => {
    expect(living((b) => { b.person('c', 'm'); b.family('u', ['c', 'p'], [], '1900'); })).toBe(false);
    expect(living((b) => { b.person('m', 'f', 'm', { death: '1901' }); b.family('u', ['m'], ['p']); })).toBe(false);
    expect(living((b) => { b.person('m', 'f', 'm', { birth: '1820' }); b.family('u', ['m'], ['p']); })).toBe(false);
    expect(living((b) => { b.person('m', 'f', 'm', { birth: '1900' }); b.family('u', ['m'], ['p']); })).toBe(true);
  });
  it('рік рідного брата доводить через спільну матір', () => {
    expect(living((b) => { b.person('m', 'f'); b.person('s', 'm', 's', { birth: '1830' }); b.family('u', ['m'], ['p', 's']); })).toBe(false);
  });
  it('недоведений зв’язок, прийомні й подружжя нічого не доводять', () => {
    expect(living((b) => { b.person('k', 'm', 'k', { birth: '1850' }); b.tree.unions.u = { id: 'u', partners: ['p'], status: 'family' }; b.link('k', 'p', 'u', 'birth', 'hypothesis'); })).toBe(true);
    expect(living((b) => { b.person('m', 'f', 'm', { birth: '1820' }); b.family('u', ['m'], ['p'], undefined, 'adopted'); })).toBe(true);
    expect(living((b) => { b.person('c', 'm', 'c', { birth: '1850' }); b.family('u', ['c', 'p']); })).toBe(true);
  });
  it('власна дата важить більше за дати рідних', () => {
    expect(living((b) => { b.person('k', 'm', 'k', { birth: '1850' }); b.family('u', ['p'], ['k']); }, { birth: '1950' })).toBe(true);
  });
  it('у важкій родині', () => {
    const dead = Object.keys(tree.persons).filter((id) => !isLiving(ix, id, now)).sort();
    expect(dead).toEqual(['baba', 'baba2', 'bezimenna', 'did', 'korin', 'mariia-1', 'prababa', 'prababa2', 'pradid', 'pradid2', 'pryimachka', 'pryimak', 'ridna', 'ridnyi']);
  });
});

describe('пошук (D-10, D-11)', () => {
  it('знаходить за кожним прізвищем, з апострофом і без, за частиною й з однією помилкою', () => {
    expect(search(ix, 'Криниця')).toEqual(['diadko']);
    expect(search(ix, 'криничний петро')).toContain('diadko');
    expect(search(ix, 'мороз')).toEqual(expect.arrayContaining(['pradid2', 'prababa2', 'baba2']));
    expect(search(ix, 'Основяненко')).toEqual(['tittka']);
    expect(search(ix, 'левицька')).toEqual(['tittka']);
    expect(search(ix, 'Креничний іван')).toContain('tato');
    expect(search(ix, 'Коваль Вербівка')).toEqual([]);
  });
  it('порожнє й дивне не ламає', () => {
    for (const q of ['', '   ', '.*(', '’', '\\']) expect(Array.isArray(search(ix, q))).toBe(true);
    expect(search(ix, 'кринична', 2)).toHaveLength(2);
  });
});

describe('схожі люди (D-5, E01-REQ-06)', () => {
  it('знаходить того самого за дівочим, іншим написанням і близьким роком', () => {
    expect(similar(ix, { surname: 'Криниця', given: 'Петро' })).toEqual(['diadko']);
    expect(similar(ix, { surname: 'Коваль', given: 'Марія' }, 1929)).toEqual(['mariia-1', 'mariia-2']);
    expect(similar(ix, { surname: 'Коваль', given: 'Марія' })).toContain('mama');
    expect(similar(ix, { surname: 'Криничий', given: 'Андрій' }, 1988)).toEqual(['brat']);
  });
  it('дівоче й прізвище після шлюбу перевіряємо обидва', () => {
    expect(similar(ix, { surname: 'Бондар', maiden: 'Криничний', given: 'Андрій' }, 1988)).toEqual(['brat']);
  });
  it('той, хто вже стоїть на цьому місці, схожий і без прізвища чи з іншим, і йде першим', () => {
    expect(similar(ix, { given: 'Андрій' }, undefined, ['brat'])).toEqual(['brat']);
    expect(similar(ix, { given: 'Андрій', surname: 'Зовсімінший' }, undefined, ['brat'])).toEqual(['brat']);
    expect(similar(ix, { given: 'Андрій' }, 1900, ['brat'])).toEqual([]);
    expect(similar(ix, { surname: 'Коваль', given: 'Марія' }, 1929, ['mariia-2'])).toEqual(['mariia-2', 'mariia-1']);
  });
  it('різні роки, інше по батькові чи порожнє ім’я — не схожі', () => {
    expect(similar(ix, { surname: 'Коваль', given: 'Марія' }, 1870)).toEqual([]);
    expect(similar(ix, { surname: 'Криничний', given: 'Андрій', patronymic: 'Степанович' })).toEqual([]);
    expect(similar(ix, { given: 'Марія' })).toEqual([]);
    expect(similar(ix, {})).toEqual([]);
  });
});

it('велике дерево має рівно стільки людей, скільки просили', () => {
  for (const n of [1, 2, 7, 300, 2000]) expect(Object.keys(syntheticTree(n).persons)).toHaveLength(n);
});
