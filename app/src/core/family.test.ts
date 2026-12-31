import { describe, expect, it } from 'vitest';
import { sampleTree } from '../data/sample';
import { buildFamily, layoutFamily, type FamilyView, type RowMetrics } from './family';
import { shuffled, stressFamily, syntheticTree } from './fixtures';
import { kinship, sibsKey } from './kinship';
import { indexTree, mainParents, partnerIn, siblings, unions } from './tree';
import type { Id, Tree } from './types';

const uneven = (k: string) => 80 + ([...k].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7) % 260);
const M = (height: RowMetrics['height'] = uneven): RowMetrics => ({ cardW: 160, gap: 14, far: 36, head: 40, pad: 20, height });
/** Як у застосунку: три покоління вгору, решта від початку; all — розгорнуто все. */
const start = (t: Tree): FamilyView => { const ix = indexTree(t); return { parents: (id, g) => g === 0 || (g < 2 && mainParents(ix, id).length > 0), has: (_, first) => first }; };
const every = (t: Tree): FamilyView => { const ix = indexTree(t); return { parents: (id, g) => g === 0 || mainParents(ix, id).length > 0, has: () => true }; };
const draw = (t: Tree, view = every(t), m = M()) => { const ix = indexTree(t), f = buildFamily(ix, t.me, view); return { ix, f, l: layoutFamily(f, m) }; };
const who = (t: Tree, view = every(t)) => draw(t, view).f.units.flatMap((u) => u.cols.flatMap((c) => c.cells));

function expectClean({ f, l }: ReturnType<typeof draw>, m = M()) {
  expect(l.boxes.size).toBe(f.units.length);
  for (const us of f.rows.values()) for (let i = 1; i < us.length; i++) {
    const a = l.boxes.get(us[i - 1]!.key)!, b = l.boxes.get(us[i]!.key)!;
    expect(b.x - a.x - a.w, `${a.key} і ${b.key}`).toBeGreaterThanOrEqual(m.gap - 1);
  }
  for (const b of l.boxes.values()) {
    const band = l.bands.find((x) => x.row === b.unit.row)!;
    expect(b.x).toBeGreaterThanOrEqual(m.pad - 1); expect(b.x + b.w).toBeLessThanOrEqual(l.w - m.pad + 1);
    expect(b.y).toBeGreaterThanOrEqual(band.y); expect(b.y + b.h).toBeLessThanOrEqual(band.y + band.h);
  }
  // Лінії різних родин ніколи не лежать одна на одній
  const buses = new Map<string, [number, number, string][]>();
  for (const e of l.edges) {
    const h = /Q[\d.-]+ ([\d.-]+) /.exec(e.d), xs = [...e.d.matchAll(/(?:^M|Q)([\d.-]+)/g)].map((x) => +x[1]!);
    if (!h) continue;
    const k = h[1]!, fam = e.key.split('>')[0]!, list = buses.get(k) ?? [];
    buses.set(k, [...list, [Math.min(...xs), Math.max(...xs), fam]]);
  }
  for (const list of buses.values()) {
    const spans = new Map<string, [number, number]>();
    for (const [a, b, k] of list) { const s = spans.get(k); spans.set(k, s ? [Math.min(s[0], a), Math.max(s[1], b)] : [a, b]); }
    const r = [...spans.values()].sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < r.length; i++) expect(r[i]![0]).toBeGreaterThan(r[i - 1]![1]);
  }
}

describe('дерево вшир (AD-18)', () => {
  it('рамки не перекриваються, лінії різних родин не зливаються: важка родина, приклад, 300 людей', () => {
    for (const t of [stressFamily(), sampleTree('uk'), syntheticTree(300)]) { expectClean(draw(t)); expectClean(draw(t, start(t))); }
  });
  it('і в будь-якому поєднанні згорнутого та висот', () => {
    for (const t of [stressFamily(), syntheticTree(300)]) for (let seed = 1; seed <= 25; seed++) {
      const ix = indexTree(t), m = M((k) => 60 + (uneven(k + seed) % (seed * 12)));
      expectClean(draw(t, { parents: (id, g) => g === 0 || (mainParents(ix, id).length > 0 && uneven(id + seed) % 3 > 0), has: (k) => uneven(k + seed) % 2 > 0 }, m), m);
    }
  });
  it('в одній рамці лише подружжя: брат чи сестра завжди в окремій', () => {
    for (const t of [stressFamily(), sampleTree('uk'), syntheticTree(300)]) {
      const { ix, f } = draw(t);
      for (const u of f.units) {
        const heads = u.cols.map((c) => c.cells[0]!.id);
        if (heads[0] && heads[1]) expect(unions(ix, heads[0]).some((x) => x.partners.includes(heads[1]!)), 'батько й мати').toBe(true);
        for (const c of u.cols) for (const x of c.cells.slice(1)) {
          expect(partnerIn(ix.tree.unions[x.union!]!, c.cells[0]!.id!)).toBe(x.id);
          expect(siblings(ix, c.cells[0]!.id!).some((s) => s.id === x.id)).toBe(false);
        }
      }
    }
  });
  it('видно від початку: братів і сестер «Ви», батькових і маминих, та їхніх дітей у вашому ряду', () => {
    const t = stressFamily(), { ix, f } = draw(t, start(t)), row = (id: Id) => f.units.find((u) => u.cols.some((c) => c.cells.some((x) => x.id === id)))?.row;
    for (const s of siblings(ix, t.me)) expect(row(s.id), s.id).toBe(0);
    const aunts = mainParents(ix, t.me).flatMap((p) => siblings(ix, p.parent!).filter((s) => !s.half));
    expect(aunts.length).toBeGreaterThan(0);
    for (const a of aunts) { expect(row(a.id), a.id).toBe(1); for (const l of ix.childLinks.get(a.id) ?? []) expect(row(l.child), l.child).toBe(0); }
  });
  it('батькова рідня ліворуч, мамина праворуч', () => {
    const t = stressFamily(), { ix, f, l } = draw(t, start(t)), x = (id: Id) => { const u = f.units.find((v) => v.cols.some((c) => c.cells[0]!.id === id))!; return l.boxes.get(u.key)!.x + u.cols.findIndex((c) => c.cells[0]!.id === id) * 160; };
    for (const p of mainParents(ix, t.me)) for (const s of siblings(ix, p.parent!).filter((y) => !y.half)) {
      if (t.persons[p.parent!]!.sex === 'm') expect(x(s.id)).toBeLessThan(x(p.parent!)); else expect(x(s.id)).toBeGreaterThan(x(p.parent!));
    }
  });
  it('уся кровна рідня та її подружжя є на дереві рівно раз, решта — з позначкою «ще раз»', () => {
    for (const t of [stressFamily(), sampleTree('uk'), syntheticTree(300)]) {
      const cells = who(t).filter((c) => c.id), once = cells.filter((c) => !c.repeat).map((c) => c.id!);
      expect(new Set(once).size).toBe(once.length);
      for (const [id, p] of kinship(indexTree(t)).place) if (p.kin.type === 'blood' || p.kin.type === 'me') expect(once, id).toContain(id);
    }
  });
  it('ті самі дані дають те саме дерево, хоч би як лежали записи', () => {
    const t = stressFamily();
    expect(draw(shuffled(t)).l).toEqual(draw(t).l);
  });
  it('розгорнути чи згорнути — решта рамок лишається тими самими (INV-1)', () => {
    const t = stressFamily(), base = start(t), ix = indexTree(t), dad = mainParents(ix, t.me)[0]!.parent!;
    const a = new Set(draw(t, base).f.units.map((u) => u.key)), b = new Set(draw(t, { ...base, has: (k, first) => (k === sibsKey(dad) ? false : first) }).f.units.map((u) => u.key));
    expect(b.size).toBeLessThan(a.size);
    for (const k of b) expect(a.has(k), k).toBe(true);
  });
  it('одна людина без родичів: вона й порожні місця для батьків', () => {
    const t = stressFamily(), alone: Tree = { ...t, persons: { [t.me]: t.persons[t.me]! }, unions: {}, links: {}, claims: {}, citations: {}, proposals: {}, materials: {} };
    const { f, l } = draw(alone, start(alone));
    expect(f.units.map((u) => u.row).sort()).toEqual([0, 1]);
    expect(f.units.find((u) => u.row === 1)!.cols.map((c) => c.cells[0]!.ghost?.kind)).toEqual(['father', 'mother']);
    expectClean({ f, l, ix: indexTree(alone) });
  });
  it('лише перегляд: порожніх місць немає, один із батьків стоїть сам, решта та сама', () => {
    const t = stressFamily(), alone: Tree = { ...t, persons: { [t.me]: t.persons[t.me]! }, unions: {}, links: {}, claims: {}, citations: {}, proposals: {}, materials: {} };
    expect(draw(alone, { ...start(alone), fixed: true }).f.units.map((u) => u.row)).toEqual([0]);
    const people = (f: ReturnType<typeof draw>['f']) => new Set(f.units.flatMap((u) => u.cols.flatMap((c) => c.cells.flatMap((x) => x.id ?? []))));
    for (const x of [t, sampleTree('uk')]) {
      const { f, l } = draw(x, { ...start(x), fixed: true });
      expect(f.units.some((u) => !u.cols.length || u.cols.some((c) => c.cells.some((y) => y.ghost)))).toBe(false);
      expect(people(f)).toEqual(people(draw(x, start(x)).f));
      expectClean({ f, l, ix: indexTree(x) });
    }
  });
  it('батьки стоять посередині над дітьми, коли сусіди не заважають', () => {
    const t = sampleTree('uk'), { f, l } = draw(t, { parents: (_, g) => g === 0, has: (_, first) => first });
    const top = f.fams.find((x) => x.at === 'mid')!, p = l.boxes.get(top.from)!, xs = top.kids.map((k) => l.boxes.get(k.unit)!.x + (k.col + 0.5) * 160);
    expect(Math.abs(p.x + p.w / 2 - xs.reduce((s, x) => s + x, 0) / xs.length)).toBeLessThanOrEqual(40);
  });
});
