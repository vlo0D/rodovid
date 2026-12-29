import { describe, expect, it } from 'vitest';
import { build, shuffled, stressFamily, syntheticTree } from './fixtures';
import { famKey, kinship, sibsKey, unionKeyOf, type Kinship } from './kinship';
import { buildNodes, type Node } from './layout';
import { childrenOfUnion, indexTree, mainParents, partnerIn, siblings, unions, type Index } from './tree';
import type { Id } from './types';

/** Кого видно в картці предка: так само, як малює src/ui/Card.tsx. */
function visible(ix: Index, kin: Kinship, host: Id, open: string[]): Set<Id> {
  const out = new Set<Id>([host]), has = (k: string) => open.includes(k), line = kin.path;
  const row = (id: Id, deep = true) => {
    out.add(id);
    if (deep && has(famKey(id))) for (const u of unions(ix, id)) {
      const mate = partnerIn(u, id);
      if (mate) row(mate, false);
      childrenOfUnion(ix, u.id).forEach((c) => { if (!out.has(c)) row(c); });
    }
  };
  if (has(sibsKey(host))) siblings(ix, host).forEach((s) => row(s.id));
  for (const u of unions(ix, host)) {
    const kids = childrenOfUnion(ix, u.id), mate = partnerIn(u, host);
    if (kids.some((c) => line.has(c))) continue;
    if (mate) row(mate, unions(ix, mate).length > 1);
    if (has(unionKeyOf(u.id))) kids.forEach((c) => row(c));
  }
  return out;
}
/** Кожен родич і кожне подружжя справді там, куди ведуть host і open. Повертає тих, кого дерево показати не може. */
function hidden(ix: Index): Id[] {
  const kin = kinship(ix), out: Id[] = [];
  for (const [id, { kin: k, host, open }] of kin.place) {
    expect(kin.path.has(host), `${id}: картка`).toBe(true);
    const seen = visible(ix, kin, host, open);
    if (seen.has(id)) continue;
    out.push(id);
    expect(k.type === 'none' || (k.type === 'marriage' && (k.step !== 'spouse' || k.of.type === 'marriage')), `${id} не видно в картці ${host} [${open.join()}]`).toBe(true);
    // Далека рідня через шлюб: веде туди, де видно найближчого родича
    if (k.type === 'marriage' && k.of.type !== 'marriage') expect([...seen], id).toContain(k.of.id);
  }
  return out.sort();
}

const ix = indexTree(stressFamily()), kin = kinship(ix);
const at = (id: Id) => kin.place.get(id)!;
const blood = (id: Id) => { const k = at(id).kin; return k.type === 'blood' ? [k.up, k.down, k.half ?? ''].join() : k.type; };

describe('хто кому хто', () => {
  it('кожна людина має місце, а відстані правильні', () => {
    expect(kin.place.size).toBe(Object.keys(ix.tree.persons).length);
    expect(Object.fromEntries(['me', 'tato', 'baba', 'korin', 'brat', 'po-tatu', 'po-tatu-2', 'po-mami', 'nevidomo', 'syn', 'diadko', 'd13', 'mariia-1', 'dytyna'].map((i) => [i, blood(i)]))).toEqual({
      me: 'me', tato: '1,0,', baba: '2,0,', korin: '4,0,', brat: '1,1,', 'po-tatu': '1,1,father', 'po-tatu-2': '1,1,father', 'po-mami': '1,1,mother',
      nevidomo: '1,2,', syn: '0,1,', diadko: '2,1,', d13: '2,2,', 'mariia-1': '3,1,', dytyna: '1,2,',
    });
    expect(kin.depth).toBe(4);
  });
  it('подружжя й рідня через шлюб', () => {
    expect(at('cholovik').kin).toMatchObject({ type: 'marriage', step: 'spouse', of: { type: 'me' } });
    expect(at('partnerka').kin).toMatchObject({ type: 'marriage', step: 'spouse', of: { id: 'sestra' } });
    expect(at('partnerky-tato').kin).toMatchObject({ type: 'marriage', step: 'parent', of: { id: 'partnerka' } });
    expect(at('pasynok').kin).toMatchObject({ type: 'marriage', step: 'child', of: { id: 'cholovik' } });
    expect(at('chuzha').kin.type).toBe('none');
  });
  it('прийомні батьки предка — не «зв’язок невідомий»', () => {
    expect(at('pryimak').kin).toMatchObject({ type: 'marriage', step: 'parent', of: { id: 'prababa' } });
    expect(at('pryimachka')).toMatchObject({ host: 'prababa', open: [] });
  });
  it('дружина-двоюрідна сестра — передусім дружина, а спільні діти — діти', () => {
    const b = build('me');
    for (const [id, sex] of [['me', 'm'], ['tato', 'm'], ['diadko', 'm'], ['did', 'm'], ['kuzyna', 'f'], ['syn', 'm'], ['onuk', 'm']] as const) b.person(id, sex);
    b.family('u1', ['did'], ['tato', 'diadko']); b.family('u2', ['tato'], ['me']); b.family('u3', ['diadko'], ['kuzyna']);
    b.family('u4', ['me', 'kuzyna'], ['syn']); b.family('u5', ['syn'], ['onuk']);
    const i = indexTree(b.tree), k = kinship(i);
    expect(k.place.get('kuzyna')!.kin).toMatchObject({ type: 'marriage', step: 'spouse', of: { type: 'me' } });
    expect(k.place.get('syn')!.kin).toMatchObject({ type: 'blood', up: 0, down: 1 });
    expect(k.place.get('onuk')!.kin).toMatchObject({ type: 'blood', up: 0, down: 2 });
    expect(hidden(i)).toEqual([]);
  });
  it('шлях іде найкоротшою лінією від «мене» до картки', () => {
    expect(kin.path.get('korin')).toEqual(['me', 'mama', 'did', 'pradid', 'korin']);
    for (const [id, line] of kin.path) line.forEach((x, i) => { if (i) expect(mainParents(ix, line[i - 1]!).map((l) => l.parent), id).toContain(x); });
  });
});

describe('ключі розкриття ведуть до людини (V-13)', () => {
  it('у важкій родині', () => {
    expect(at('po-tatu')).toMatchObject({ host: 'tato', open: [unionKeyOf('u-tato-1')] });
    expect(at('nevidomo')).toMatchObject({ host: 'mama', open: [unionKeyOf('u-mama-1'), famKey('po-mami')] });
    expect(at('d07')).toMatchObject({ host: 'tato', open: [sibsKey('tato'), famKey('diadko')] });
    expect(at('syn')).toMatchObject({ host: 'me', open: [unionKeyOf('u-mii')] });
    expect(at('pasynok')).toMatchObject({ host: 'me', open: [famKey('cholovik')] });
    expect(at('kolyshnia')).toMatchObject({ host: 'me', open: [famKey('cholovik')] });
    expect(hidden(ix)).toEqual(['chuzha', 'ne-toi', 'partnerky-tato', 'pryimachka', 'pryimak']);
  });
  it('очима кожної людини з важкої родини', () => {
    for (const me of Object.keys(ix.tree.persons)) hidden(indexTree({ ...ix.tree, me }));
  });
  it('у дереві на 300 людей видно всіх', () => {
    const i = indexTree(syntheticTree(300));
    expect(hidden(i)).toEqual([]);
  });
  it('батьки записані окремими сім’ями: рідні від мами видно серед братів і сестер', () => {
    const b = build('me');
    for (const [id, sex] of [['me', 'f'], ['t', 'm'], ['m', 'f'], ['s', 'm'], ['ds', 'f']] as const) b.person(id, sex);
    b.family('u1', ['t'], ['me']); b.family('u2', ['m'], ['me', 's']); b.family('u3', ['s'], ['ds']);
    const i = indexTree(b.tree);
    expect(kinship(i).place.get('ds')).toMatchObject({ host: 'me', open: [sibsKey('me'), famKey('s')] });
    expect(hidden(i)).toEqual([]);
  });
  it('відхилений зв’язок не веде в чужу родину', () => {
    const t = stressFamily();
    t.links['u-tato-1-syn-tato'] = { id: 'u-tato-1-syn-tato', child: 'po-tatu-2', parent: 'tato', union: 'u-tato-1', type: 'birth', status: 'rejected' };
    const i = indexTree(t);
    expect(kinship(i).place.get('po-tatu-2')!.open).toEqual([unionKeyOf('u-tato-3')]);
    hidden(i);
  });
});

describe('стійкість', () => {
  it('порядок записів нічого не міняє (AD-12)', () => {
    const other = kinship(indexTree(shuffled(ix.tree)));
    for (const [id, p] of kin.place) expect(other.place.get(id), id).toEqual(p);
    expect(other.path).toEqual(kin.path);
  });
  it('коло в даних не зациклює (D-2)', () => {
    const b = build('a');
    b.person('a', 'f'); b.person('b', 'm'); b.person('c', 'f');
    b.family('u1', ['b'], ['a']); b.family('u2', ['c'], ['b']); b.family('u3', ['a'], ['c']);
    const i = indexTree(b.tree);
    expect(kinship(i).place.size).toBe(3);
    const nodes: Node[] = [];
    const walk = (n: Node) => { nodes.push(n); n.kids.forEach(walk); };
    walk(buildNodes(i, 'a', { isOpen: () => true }));
    expect(nodes.filter((n) => n.id).map((n) => [n.id, !!n.repeat])).toEqual([['a', false], ['b', false], ['c', false], ['a', true]]);
  });
});
