import { famKey, sibsKey, unionKeyOf } from './kinship';
import { byBirth, childrenOfUnion, homeUnion, mainParents, partnerIn, unions, type Index } from './tree';
import type { Id, Status } from './types';

/**
 * AD-18: дерево вшир. Ряд — покоління: row 0 — той, від кого дерево, вище — предки, нижче — діти.
 * Одна рамка (Unit) — одне подружжя; поруч у ряду — брати, сестри, двоюрідні зі своїми рамками.
 */
export interface Cell { id: Id | null; /** Порожнє місце: кого й до кого додати. */ ghost?: { of: Id; kind: 'father' | 'mother' }; /** Шлюб, через який людина в цій рамці. */ union?: Id; repeat?: boolean }
/** Згорнуте чи розгорнуте поруч: key — у TreeUi, first — як було від початку. */
export interface Fold { key: string; open: boolean; first: boolean; count: number }
export interface Column { cells: Cell[]; /** Брати й сестри першого в стовпчику. */ sibs?: Fold; /** Діти: усі або від шлюбу union. */ kids: (Fold & { union?: Id })[]; /** Чи показано батьків; undefined — не питаємо. */ up?: boolean }
export interface Unit { key: string; row: number; cols: Column[]; /** Предок, через якого ця родина в дереві: за ним колір гілки. */ via: (Id | null)[]; repeat?: boolean }
export interface Fam { key: string; from: string; /** Звідки лінія: стовпчик або середина рамки. */ at: 0 | 1 | 'mid'; via: Id | null; kids: { unit: string; col: 0 | 1; id: Id; soft: boolean }[] }
export interface Family { rows: Map<number, Unit[]>; units: Unit[]; fams: Fam[] }

export interface FamilyView { /** Лише перегляд: порожніх місць немає. */ fixed?: boolean; parents: (id: Id, gen: number) => boolean; has: (key: string, first: boolean) => boolean }
/** Братів і сестер «Ви» та батьків видно від початку: це й є «паралельно до мене». */
export const sibsFirst = (gen: number) => gen <= 1;

const isSoft = (s?: Status) => !!s && s !== 'confirmed' && s !== 'family';

export function buildFamily(ix: Index, root: Id, view: FamilyView): Family {
  const rows = new Map<number, Unit[]>(), units: Unit[] = [], fams: Fam[] = [];
  const seen = new Set<Id>(), used = new Map<string, number>();
  const push = (u: Unit) => { units.push(u); const r = rows.get(u.row); if (r) r.push(u); else rows.set(u.row, [u]); };
  /** Та сама людина вдруге отримує власний ключ (V-8). */
  const keyOf = (id: Id) => { const n = used.get(id) ?? 0; used.set(id, n + 1); return n ? `${id}~${n}` : id; };
  const soft = (child: Id, union: Id) => (ix.parents.get(child) ?? []).filter((l) => l.union === union).some((l) => isSoft(l.status));
  const kidsOf = (u: Id) => byBirth(ix, childrenOfUnion(ix, u));

  // ---------- предки: спершу лише хто кому батько, щоб лінія мала перевагу над боковими ----------
  interface Line { unit: Unit; child: Id; dad?: Line; mom?: Line }
  const lineUp = (child: Id, gen: number): Line | undefined => {
    if (!view.parents(child, gen)) return undefined;
    const ps = mainParents(ix, child).map((l) => l.parent!), sex = (p: Id) => ix.tree.persons[p]!.sex;
    if (view.fixed && !ps.length) return undefined;
    const cells: Cell[] = ps.map((id) => ({ id }));
    if (ps.length < 2 && !view.fixed) {
      const has = ps[0] && sex(ps[0]);
      if (has !== 'm') cells.unshift({ id: null, ghost: { of: child, kind: 'father' } });
      if (cells.length < 2) cells.push({ id: null, ghost: { of: child, kind: 'mother' } });
    }
    const line: Line = { child, unit: { key: `${child}^`, row: gen + 1, via: cells.map((c) => c.id), cols: [] } };
    const fresh = cells.map((c) => { const r = !!c.id && seen.has(c.id); if (c.id) seen.add(c.id); return !r; });
    line.unit.cols = cells.map((c, i): Column => ({ cells: [fresh[i] ? c : { ...c, repeat: true }], kids: [] }));
    const up = (i: 0 | 1) => { const c = cells[i]; return c?.id && fresh[i] ? lineUp(c.id, gen + 1) : undefined; };
    line.dad = up(0); line.mom = up(1);
    cells.forEach((c, i) => { if (c.id && fresh[i]) line.unit.cols[i]!.up = !!(i ? line.mom : line.dad); });
    return line;
  };

  // ---------- бокові: людина, її подружжя в тій самій рамці, під ними діти ----------
  /** first — скільки поколінь нижче видно від початку. */
  const down = (id: Id, row: number, via: Id | null, first: number): Unit => {
    const again = seen.has(id);
    seen.add(id);
    const u: Unit = { key: keyOf(id), row, via: [via], cols: [{ cells: [{ id, ...(again ? { repeat: true } : {}) }], kids: [] }], ...(again ? { repeat: true } : {}) };
    push(u);
    if (!again) family(u, 0, id, unions(ix, id), first, id === root);
    return u;
  };
  /** Подружжя з указаних шлюбів — у стовпчик, їхні діти — у ряд нижче. */
  const family = (u: Unit, col: 0 | 1, id: Id, list: typeof ix.tree.unions[string][], first: number, each: boolean) => {
    const c = u.cols[col]!;
    for (const x of list) { const m = partnerIn(x, id); if (m) { c.cells.push({ id: m, union: x.id, ...(seen.has(m) ? { repeat: true } : {}) }); seen.add(m); } }
    const withKids = list.map((x) => [x.id, kidsOf(x.id)] as const).filter(([, k]) => k.length);
    if (!withKids.length) return;
    const def = first > 0, fold = (key: string, count: number, union?: Id): Fold & { union?: Id } => ({ key, first: def, open: view.has(key, def), count, ...(union ? { union } : {}) });
    c.kids = each ? withKids.map(([x, k]) => fold(unionKeyOf(x), k.length, x)) : [fold(famKey(id), withKids.reduce((s, [, k]) => s + k.length, 0))];
    withKids.forEach(([x, kids], i) => {
      if (!(each ? c.kids[i]! : c.kids[0]!).open) return;
      const f: Fam = { key: `${u.key}/${x}`, from: u.key, at: u.cols.length > 1 ? col : 0, via: u.via[col] ?? null, kids: [] };
      fams.push(f);
      for (const k of kids) f.kids.push({ unit: down(k, u.row - 1, u.via[col] ?? null, first - 1).key, col: 0, id: k, soft: soft(k, x) });
    });
  };

  /** Рідні брати й сестри: діти тієї самої сім'ї. Зведені стоять під другим шлюбом спільного батька чи матері. */
  const full = (id: Id) => { const h = homeUnion(ix, id); return h ? kidsOf(h.id).filter((x) => x !== id) : []; };
  /** Батьки людини з усіма їхніми дітьми. self кладе саму людину (з її рамкою) на її місце. */
  const parentsOf = (l: Line, gen: number, col: 0 | 1, self: () => Unit, place: 'left' | 'right' | 'among') => {
    push(l.unit);
    const home = homeUnion(ix, l.child), sibs = full(l.child), key = sibsKey(l.child), first = sibsFirst(gen);
    const open = sibs.length > 0 && view.has(key, first), via = gen ? l.child : null;
    const f: Fam = { key: `${l.unit.key}/`, from: l.unit.key, at: l.unit.cols.every((c) => c.cells[0]!.id) || !l.unit.cols.some((c) => c.cells[0]!.id) ? 'mid' : l.unit.cols[0]!.cells[0]!.id ? 0 : 1, via, kids: [] };
    const depth = gen <= 1 ? 1 : 0;
    const add = (id: Id) => { const u = down(id, gen, via, depth); f.kids.push({ unit: u.key, col: 0, id, soft: !!home && soft(id, home.id) }); };
    // Діти батька чи матері від інших шлюбів — із зовнішнього боку
    const others = () => l.unit.cols.forEach((c, i) => {
      const id = c.cells[0]!.id;
      if (id && !c.cells[0]!.repeat) family(l.unit, i as 0 | 1, id, unions(ix, id).filter((x) => x.id !== home?.id && (partnerIn(x, id) || kidsOf(x.id).length)), gen === 0 ? 1 : 0, true);
    });
    const me = () => { const u = self(); f.kids.push({ unit: u.key, col, id: l.child, soft: !!home && mainParents(ix, l.child).some((p) => isSoft(p.status)) }); return u; };
    if (place === 'left') others();
    const row = open ? sibs : [];
    const cut = place === 'left' ? row.length : place === 'right' ? 0 : byBirth(ix, [...row, l.child]).indexOf(l.child);
    row.slice(0, cut).forEach(add);
    const u = me();
    if (sibs.length) u.cols[col]!.sibs = { key, first, open, count: sibs.length };
    row.slice(cut).forEach(add);
    if (place !== 'left') others();
    fams.push(f);
  };

  // Порядок обходу — порядок у кожному ряду зліва направо: рідня батька ліворуч, рідня матері праворуч
  const before = (l: Line, gen: number) => { if (l.dad) { before(l.dad, gen + 1); parentsOf(l.dad, gen + 1, 0, () => l.unit, 'left'); } };
  const after = (l: Line, gen: number) => {
    if (l.dad) after(l.dad, gen + 1);
    if (l.mom) { before(l.mom, gen + 1); parentsOf(l.mom, gen + 1, 1, () => l.unit, 'right'); after(l.mom, gen + 1); }
  };
  seen.add(root);
  const top = lineUp(root, 0);
  seen.delete(root);
  const me = () => { const u = down(root, 0, null, 2); u.cols[0]!.up = !!top; return u; };
  if (top) { before(top, 0); parentsOf(top, 0, 0, me, 'among'); after(top, 0); } else me();
  return { rows, units, fams };
}

// ---------- розкладка ----------
export interface RowMetrics { cardW: number; /** Між рамками братів і сестер. */ gap: number; /** Між різними родинами. */ far: number; /** Смужка над рядом: назва покоління й лінії до дітей. */ head: number; pad: number; height: (key: string) => number }
export interface RowBox { key: string; x: number; y: number; w: number; h: number; unit: Unit }
export interface RowEdge { key: string; from: string; to: string; /** До кого веде лінія. */ id: Id; via: Id | null; soft: boolean; d: string }
export interface Band { row: number; y: number; h: number }
export interface RowLayout { boxes: Map<string, RowBox>; edges: RowEdge[]; bands: Band[]; w: number; h: number }

const STEP = 12;
/**
 * Порядок у рядах сталий, тож шукаємо лише відстані: батьки посередині над дітьми, діти якнайближче одне до одного, ніхто нікого не торкається.
 * Це опукла задача найменших квадратів: ряд за рядом розв'язуємо її точно (PAVA), доки ніщо вже не рухається.
 */
export function layoutFamily(f: Family, m: RowMetrics): RowLayout {
  const n = f.units.length, at = new Map(f.units.map((u, i) => [u.key, i]));
  const x = new Float64Array(n), w = f.units.map((u) => u.cols.length * m.cardW);
  const home = new Map<string, Fam>(); // сім'я, де рамка — дитина: за нею відстань до сусідів
  const fams = f.fams.map((fam) => {
    const p = at.get(fam.from)!, kids = fam.kids.map((k) => { if (!k.col) home.set(k.unit, fam); return { i: at.get(k.unit)!, off: (k.col + 0.5) * m.cardW }; });
    return { p, off: fam.at === 'mid' ? w[p]! / 2 : (fam.at + 0.5) * m.cardW, kids };
  });
  const asParent: number[][] = f.units.map(() => []), asKid: [number, number][][] = f.units.map(() => []);
  fams.forEach((fam, k) => { asParent[fam.p]!.push(k); fam.kids.forEach((c, j) => asKid[c.i]!.push([k, j])); });
  const lines = [...f.rows].sort((a, b) => a[0] - b[0]).map(([, us]) => {
    const ids = us.map((u) => at.get(u.key)!), sep = [0];
    for (let i = 1; i < us.length; i++) sep.push(sep[i - 1]! + w[ids[i - 1]!]! + (home.get(us[i]!.key) && home.get(us[i]!.key) === home.get(us[i - 1]!.key) || sameFam(f, us[i - 1]!, us[i]!) ? m.gap : m.far));
    const mid = (sep.at(-1)! + w[ids.at(-1)!]!) / 2;
    ids.forEach((id, i) => { x[id] = sep[i]! - mid; });
    return { ids, sep };
  });
  const mean = (fam: (typeof fams)[number]) => fam.kids.reduce((s, c) => s + x[c.i]! + c.off, 0) / fam.kids.length;
  const NEAR = 0.03;
  let moved = 0;
  const settle = ({ ids, sep }: (typeof lines)[number]) => {
    // Блоки PAVA: кожен — сусіди, що впритул одне до одного
    const sum: number[] = [], wt: number[] = [], len: number[] = [];
    const want = ids.map((i): [number, number] => {
      let s = 0, q = 0;
      for (const k of asParent[i]!) { const fam = fams[k]!, c = 1 + NEAR * fam.kids.length; s += c * (mean(fam) - fam.off); q += c; }
      for (const [k, j] of asKid[i]!) { const fam = fams[k]!, a = x[fam.p]! + fam.off, c = 1 / fam.kids.length; s += c * (x[i]! + a - mean(fam)) + NEAR * (a - fam.kids[j]!.off); q += c + NEAR; }
      return q ? [s / q, q] : [x[i]!, 0.01];
    });
    want.forEach(([v, q], i) => {
      sum.push((v - sep[i]!) * q); wt.push(q); len.push(1);
      while (sum.length > 1 && sum.at(-2)! / wt.at(-2)! >= sum.at(-1)! / wt.at(-1)!) { const s = sum.pop()!, b = wt.pop()!, l = len.pop()!; sum[sum.length - 1]! += s; wt[wt.length - 1]! += b; len[len.length - 1]! += l; }
    });
    let i = 0;
    sum.forEach((s, b) => { const y = s / wt[b]!; for (let k = 0; k < len[b]!; k++, i++) { const v = y + sep[i]!; moved = Math.max(moved, Math.abs(v - x[ids[i]!]!)); x[ids[i]!] = v; } });
  };
  for (let round = 0; round < 400; round++) { moved = 0; lines.forEach(settle); for (let i = lines.length - 2; i > 0; i--) settle(lines[i]!); if (moved < 0.1) break; }

  const left = Math.min(...x) - m.pad, X = (i: number) => Math.round((x[i]! - left) * 2) / 2;
  // Смуги ліній під кожним рядом: дві різні родини ніколи не лежать на одній висоті одна поверх одної
  const lane = new Array<number>(fams.length).fill(0), lanes = new Map<number, [number, number][][]>();
  fams.map((fam, k) => { const a = X(fam.p) + fam.off, cs = fam.kids.map((c) => X(c.i) + c.off); return { k, row: f.units[fam.p]!.row, a: Math.min(a, ...cs), b: Math.max(a, ...cs) }; })
    .sort((p, q) => p.a - q.a || p.k - q.k).forEach(({ k, row, a, b }) => {
      if (b - a < 1) return;
      const have = lanes.get(row) ?? []; lanes.set(row, have);
      let i = have.findIndex((l) => l.every(([s, e]) => b + 10 < s || a - 10 > e));
      if (i < 0) i = have.push([]) - 1;
      have[i]!.push([a, b]); lane[k] = i;
    });
  const boxes = new Map<string, RowBox>(), bands: Band[] = [], bottom = new Map<number, number>();
  let y = m.pad;
  for (const [row, us] of [...f.rows].sort((a, b) => b[0] - a[0])) {
    const h = Math.max(...us.map((u) => m.height(u.key)));
    for (const u of us) { const i = at.get(u.key)!; boxes.set(u.key, { key: u.key, x: X(i), y: y + m.head, w: w[i]!, h: m.height(u.key), unit: u }); }
    const under = lanes.get(row)?.length ?? 0;
    bottom.set(row, y + m.head + h);
    bands.push({ row, y, h: m.head + h + 14 + under * STEP });
    y += m.head + h + 14 + under * STEP;
  }
  const edges = f.fams.flatMap((fam, k) => {
    const p = boxes.get(fam.from)!, a = p.x + fams[k]!.off, top = p.y + p.h, bus = bottom.get(p.unit.row)! + 10 + lane[k]! * STEP;
    return fam.kids.map((c, j): RowEdge => {
      const b = boxes.get(c.unit)!, cx = b.x + fams[k]!.kids[j]!.off, dx = cx - a, q = Math.min(9, Math.abs(dx) / 2), v = Math.sign(dx);
      return { key: `${fam.key}>${c.unit}`, from: fam.from, to: c.unit, id: c.id, via: fam.via, soft: c.soft, d: Math.abs(dx) < 1 ? `M${cx} ${top}V${b.y}` : `M${a} ${top}V${bus - q}Q${a} ${bus} ${a + v * q} ${bus}H${cx - v * q}Q${cx} ${bus} ${cx} ${bus + q}V${b.y}` };
    });
  });
  return { boxes, edges, bands, w: Math.max(...f.units.map((_, i) => X(i) + w[i]!)) + m.pad, h: y + m.pad };
}
/** Подружжя на лінії належить одразу двом сім'ям: із кожного боку поруч можуть стояти його брати й сестри. */
function sameFam(f: Family, a: Unit, b: Unit): boolean {
  return f.fams.some((x) => x.kids.some((k) => k.unit === a.key) && x.kids.some((k) => k.unit === b.key));
}
