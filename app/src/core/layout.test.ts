import { describe, expect, it } from 'vitest';
import { build, shuffled, stressFamily, syntheticTree } from './fixtures';
import { kinship } from './kinship';
import { buildNodes, flat, hiddenAbove, layout, type Metrics, type View } from './layout';
import { indexTree } from './tree';
import type { Tree } from './types';

const all: View = { isOpen: () => true };
/** Різна, але стала висота: картки бувають від 90 до 700 точок. */
const uneven = (k: string) => 90 + ([...k].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7) % 610);
const M = (height: Metrics['height'] = uneven): Metrics => ({ cardW: 230, gapX: 60, gapY: 18, pad: 24, height });
const draw = (t: Tree, view = all, m = M()) => { const ix = indexTree(t), root = buildNodes(ix, t.me, view); return { root, lay: layout(root, m), nodes: flat(root) }; };

function expectClean({ lay }: ReturnType<typeof draw>, m = M()) {
  const cols = new Map<number, { y: number; h: number; key: string }[]>();
  for (const b of lay.boxes.values()) cols.set(b.x, [...(cols.get(b.x) ?? []), b]);
  for (const list of cols.values()) {
    list.sort((a, b) => a.y - b.y);
    for (let i = 1; i < list.length; i++) expect(list[i]!.y - (list[i - 1]!.y + list[i - 1]!.h), `${list[i - 1]!.key} і ${list[i]!.key}`).toBeGreaterThanOrEqual(m.gapY - 1e-6);
  }
  for (const b of lay.boxes.values()) {
    expect(b.y).toBeGreaterThanOrEqual(m.pad - 1e-6); expect(b.y + b.h).toBeLessThanOrEqual(lay.h - m.pad + 1e-6);
    expect(b.x + m.cardW).toBeLessThanOrEqual(lay.w - m.pad + 1e-6);
  }
}

describe('схема (V-7, AD-12)', () => {
  it('картки одного покоління не перекриваються у важкій родині й на 300 людях', () => {
    for (const t of [stressFamily(), syntheticTree(300), syntheticTree(2000)]) { const d = draw(t); expect(d.lay.boxes.size).toBe(d.nodes.length); expectClean(d); }
  });
  it('і в будь-якому поєднанні згорнутих гілок та висот', () => {
    const t = syntheticTree(300);
    for (let seed = 1; seed <= 40; seed++) {
      const m = M((k) => 60 + (uneven(k + seed) % (seed * 25)));
      expectClean(draw(t, { isOpen: (id, gen) => gen === 0 || uneven(id + seed) % 3 > 0 }, m), m);
    }
  });
  it('ті самі дані дають ту саму схему, хоч би як лежали записи', () => {
    const t = stressFamily();
    expect(draw(shuffled(t)).lay).toEqual(draw(t).lay);
    expect(draw(t).lay).toEqual(draw(t).lay);
  });
  it('лінії з’єднують сусідні картки, а недоведений зв’язок пунктирний', () => {
    const t = stressFamily();
    t.links['u-batky-me-tato']!.status = 'hypothesis';
    const { lay } = draw(t);
    expect(lay.edges).toHaveLength(lay.boxes.size - 1);
    for (const e of lay.edges) {
      const a = lay.boxes.get(e.from)!, b = lay.boxes.get(e.to)!;
      expect(b.x - a.x).toBe(290);
      expect(e.d).not.toMatch(/NaN|undefined/);
      expect(e.d.startsWith(`M${a.x + 230} ${a.y + a.h / 2}H`)).toBe(true);
      expect(e.soft).toBe(e.toId === 'tato');
    }
  });
  it('дерево з однієї людини: вона й два порожні місця', () => {
    const b = build('me'); b.person('me', 'u');
    const d = draw(b.tree);
    expect(d.nodes.map((n) => n.ghost?.kind ?? n.id)).toEqual(['me', 'father', 'mother']);
    expect(draw(b.tree, { isOpen: () => false }).lay.boxes.size).toBe(1);
    expectClean(d);
  });
  it('100 поколінь поспіль не ламають схему', () => {
    const b = build('p0'); b.person('p0', 'f');
    for (let i = 1; i < 100; i++) { b.person(`p${i}`, 'm'); b.family(`u${i}`, [`p${i}`], [`p${i - 1}`]); }
    const d = draw(b.tree);
    expect(d.lay.gens).toBe(101);
    expectClean(d);
  });
});

describe('порожні місця (E01-REQ-02)', () => {
  const kids = (parents: [string, 'm' | 'f' | 'u'][]) => {
    const b = build('me'); b.person('me', 'f'); parents.forEach(([id, s]) => b.person(id, s)); b.family('u', parents.map((p) => p[0]), ['me']);
    return buildNodes(indexTree(b.tree), 'me', all).kids.map((n) => n.ghost?.kind ?? n.id);
  };
  it('лише на місці того, кого бракує', () => {
    expect(kids([['t', 'm']])).toEqual(['t', 'mother']);
    expect(kids([['m', 'f']])).toEqual(['father', 'm']);
    expect(kids([['m', 'f'], ['t', 'm']])).toEqual(['t', 'm']);
    expect(kids([['a', 'f'], ['b', 'f']])).toEqual(['a', 'b']);
    expect(kids([['x', 'u']])).toHaveLength(2);
    const b = build('me'); b.person('me', 'f'); b.person('t', 'm'); b.family('u', ['t'], ['me']);
    expect(buildNodes(indexTree(b.tree), 'me', { ...all, fixed: true }).kids.map((n) => n.id), 'лише перегляд').toEqual(['t']);
  });
});

describe('людина у двох місцях (V-8)', () => {
  const { nodes } = draw(stressFamily());
  it('має окремий ключ у кожному місці, друга поява позначена', () => {
    expect(new Set(nodes.map((n) => n.key)).size).toBe(nodes.length);
    const twice = nodes.filter((n) => n.id === 'korin');
    expect(twice.map((n) => !!n.repeat)).toEqual([false, true]);
    expect(twice[1]!.kids).toEqual([]);
  });
  it('ключ картки не змінюється, коли додали другого з батьків чи прадіда (INV-1)', () => {
    const b = build('me'); b.person('me', 'f'); b.person('m', 'f'); b.person('bm', 'f');
    b.family('u', ['m'], ['me']); b.family('u2', ['bm'], ['m']);
    const keyOf = (id: string) => flat(buildNodes(indexTree(b.tree), 'me', all)).find((n) => n.id === id)!.key;
    const before = ['me', 'm', 'bm'].map(keyOf);
    b.person('t', 'm'); b.tree.unions.u = { id: 'u', partners: ['m', 't'], status: 'family' }; b.link('me', 't', 'u');
    expect(['me', 'm', 'bm'].map(keyOf)).toEqual(before);
  });
  it('сховані предки рахуються по одному разу', () => {
    const ix = indexTree(stressFamily());
    expect(hiddenAbove(ix, 'mama')).toBe(10);
    expect(hiddenAbove(ix, 'korin')).toBe(0);
  });
});

describe('швидкість (E01-REQ-13, V-11)', () => {
  const run = (t: Tree) => {
    const once = () => { const s = performance.now(), ix = indexTree(t); kinship(ix); layout(buildNodes(ix, t.me, all), M(() => 120)); return performance.now() - s; };
    once(); once();
    return Math.min(once(), once(), once());
  };
  it.each([[300, 50], [2000, 500]])('%i людей — швидше за %i мс', (n, limit) => {
    const t = syntheticTree(n);
    expect(run(t)).toBeLessThan(limit);
    // Найважче — коли «я» з краю, а решта рідня через шлюб
    const edge = Object.values(t.unions).find((u) => u.id.endsWith('-p3'))!.partners[1]!;
    expect(run({ ...t, me: edge })).toBeLessThan(limit);
  });
});
