import { yearFrom, yearTo } from './dates';
import { birthYear, childrenOfUnion, homeUnion, mainClaim, mainParents, unions, type Index } from './tree';
import { TABLES, type FuzzyDate, type Id, type Sex, type Tree } from './types';

/** Застереження, а не заборони: старі записи бувають дивні (D-8). */
export type Warning =
  | { code: 'death-before-birth' } | { code: 'very-old'; age: number }
  | { code: 'parent-too-young'; age: number } | { code: 'parent-too-old'; age: number }
  | { code: 'born-after-parent-death' } | { code: 'born-in-future' };

export interface Draft { birth?: FuzzyDate | null; death?: FuzzyDate | null; living?: boolean }
/** sex — стать людини, яку перевіряємо: чоловік може стати батьком пізніше. */
export interface Around { parents: Id[]; children: Id[]; sex?: Sex }

export function check(ix: Index, d: Draft, around: Around, now = new Date().getFullYear()): Warning[] {
  const out: Warning[] = [];
  const b = d.birth ?? undefined, x = d.death ?? undefined;
  const bMin = yearFrom(b), bMax = yearTo(b), dMin = yearFrom(x), dMax = yearTo(x);
  if (bMin !== undefined && bMin > now) out.push({ code: 'born-in-future' });
  if (b?.from && x?.to && x.to < b.from) out.push({ code: 'death-before-birth' });
  else if (bMax !== undefined) {
    const age = (dMin ?? (d.living ? now : undefined));
    if (age !== undefined && age - bMax > 110) out.push({ code: 'very-old', age: age - bMax });
  }
  const pair = (pMin?: number, pMax?: number, cMin?: number, cMax?: number, father = false) => {
    if (pMin !== undefined && cMax !== undefined && cMax - pMin < 13) out.push({ code: 'parent-too-young', age: Math.max(0, cMax - pMin) });
    if (pMax !== undefined && cMin !== undefined && cMin - pMax > (father ? 85 : 58)) out.push({ code: 'parent-too-old', age: cMin - pMax });
  };
  for (const p of around.parents) {
    const pb = mainClaim(ix, p, 'birth')?.date, pd = mainClaim(ix, p, 'death')?.date;
    const father = ix.tree.persons[p]?.sex !== 'f';
    pair(yearFrom(pb), yearTo(pb), bMin, bMax, father);
    const last = yearTo(pd);
    if (last !== undefined && bMin !== undefined && bMin > last + (father ? 1 : 0)) out.push({ code: 'born-after-parent-death' });
  }
  for (const c of around.children) {
    const cb = mainClaim(ix, c, 'birth')?.date;
    pair(bMin, bMax, yearFrom(cb), yearTo(cb), around.sex === 'm');
    if (dMax !== undefined && yearFrom(cb) !== undefined && yearFrom(cb)! > dMax + 1) out.push({ code: 'born-after-parent-death' });
  }
  return out.filter((w, i) => out.findIndex((v) => v.code === w.code) === i);
}

export function around(ix: Index, id: Id): Around {
  return { parents: mainParents(ix, id).map((l) => l.parent!), children: unions(ix, id).flatMap((u) => childrenOfUnion(ix, u.id)), sex: ix.tree.persons[id]?.sex };
}
/** Сусіди для нового родича, якого ще немає в дереві. */
export function aroundNew(ix: Index, kind: string, of: Id, union?: Id): Around {
  if (kind === 'father' || kind === 'mother' || kind === 'parent') { const u = homeUnion(ix, of); return { parents: [], children: u ? childrenOfUnion(ix, u.id) : [of], sex: kind === 'father' ? 'm' : kind === 'mother' ? 'f' : 'u' }; }
  if (kind === 'child') return { parents: union ? ix.tree.unions[union]!.partners : [of], children: [] };
  if (kind === 'sibling') return { parents: mainParents(ix, of).map((l) => l.parent!), children: [] };
  return { parents: [], children: [] };
}

/** Перша розірвана ланка в дереві: запис під чужим номером чи посилання в нікуди. undefined — дерево ціле. */
export function broken(t: Tree): string | undefined {
  const has = (table: (typeof TABLES)[number], id: Id) => Object.hasOwn(t[table], id);
  for (const table of TABLES) for (const [key, row] of Object.entries(t[table])) if (row.id !== key) return `${table}/${key}`;
  if (!has('persons', t.me)) return 'me';
  for (const u of Object.values(t.unions)) if (u.partners.length > 2 || new Set(u.partners).size < u.partners.length || !u.partners.every((p) => has('persons', p))) return `unions/${u.id}`;
  for (const l of Object.values(t.links)) if (!has('persons', l.child) || !has('unions', l.union) || (l.parent !== null && !t.unions[l.union]!.partners.includes(l.parent))) return `links/${l.id}`;
  for (const c of Object.values(t.claims)) if (!has(c.kind === 'marriage' ? 'unions' : 'persons', c.subject)) return `claims/${c.id}`;
  for (const c of Object.values(t.citations)) if (!has('claims', c.claim) || !has('materials', c.material)) return `citations/${c.id}`;
  for (const p of Object.values(t.proposals)) if (!has('materials', p.material) || !p.items.every((i) => has('persons', i.person))) return `proposals/${p.id}`;
  return undefined;
}
export { birthYear };
