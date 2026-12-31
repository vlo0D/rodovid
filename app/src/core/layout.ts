import { mainParents, type Index } from './tree';
import type { Id, Status } from './types';

/** AD-12: схема — чиста функція. Ключ — поява людини на схемі, а не сама людина (V-8). */
export interface Node {
  key: string;
  gen: number;
  id: Id | null;
  /** Порожнє місце: кого й до кого додати. */
  ghost?: { of: Id; kind: 'father' | 'mother' };
  /** Зв'язок із дитиною не доведено. */
  soft?: Status;
  repeat?: boolean;
  kids: Node[];
}
export const flat = (n: Node, out: Node[] = []): Node[] => { out.push(n); n.kids.forEach((k) => flat(k, out)); return out; };

export interface View { /** Лише перегляд: порожніх місць немає. */ fixed?: boolean; isOpen: (id: Id, gen: number) => boolean }

export function buildNodes(ix: Index, root: Id, view: View): Node {
  const seen = new Set<Id>();
  const make = (id: Id, gen: number, key: string, soft?: Status): Node => {
    const repeat = seen.has(id);
    seen.add(id);
    const n: Node = { key, gen, id, kids: [], ...(soft ? { soft } : {}), ...(repeat ? { repeat } : {}) };
    if (repeat || !view.isOpen(id, gen)) return n;
    const ps = mainParents(ix, id);
    const sex = (p: Id) => ix.tree.persons[p]!.sex;
    ps.forEach((l) => n.kids.push(make(l.parent!, gen + 1, `${key}.${l.parent}`, l.status)));
    if (ps.length < 2 && !view.fixed) {
      const has = ps[0] && sex(ps[0].parent!);
      if (has !== 'm') n.kids.unshift({ key: `${key}.father`, gen: gen + 1, id: null, ghost: { of: id, kind: 'father' }, kids: [] });
      if (has !== 'f' && n.kids.length < 2) n.kids.push({ key: `${key}.mother`, gen: gen + 1, id: null, ghost: { of: id, kind: 'mother' }, kids: [] });
    }
    return n;
  };
  return make(root, 0, 'r');
}

export interface Metrics { cardW: number; gapX: number; gapY: number; pad: number; height: (key: string) => number }
export interface Box { key: string; x: number; y: number; w: number; h: number; node: Node }
export interface Edge { key: string; from: string; to: string; d: string; soft: boolean; toId: Id | null }
export interface Layout { boxes: Map<string, Box>; edges: Edge[]; w: number; h: number; gens: number }

/** Верх і низ гілки: парні місця — картки поколінь, непарні — лінії між ними. */
type Contour = ([number, number] | undefined)[];

/** Кожна гілка зсувається рівно настільки, щоб не торкнутися сусідньої на жодному поколінні. */
export function layout(root: Node, m: Metrics): Layout {
  const contour = new Map<string, Contour>();
  const dy = new Map<string, number>();
  const measure = (n: Node): Contour => {
    const h = m.height(n.key), c: Contour = [[-h / 2, h / 2], undefined];
    const cs = n.kids.map(measure);
    if (cs.length === 2) {
      const [a, b] = cs as [Contour, Contour];
      let s = 0;
      for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] && b[i]) s = Math.max(s, a[i]![1] - b[i]![0] + m.gapY);
      dy.set(n.kids[0]!.key, -s / 2);
      dy.set(n.kids[1]!.key, s / 2);
    } else if (cs.length === 1) dy.set(n.kids[0]!.key, 0);
    const add = (i: number, t: number, b: number) => { const have = c[i]; c[i] = have ? [Math.min(have[0], t), Math.max(have[1], b)] : [t, b]; };
    n.kids.forEach((k, i) => {
      const o = dy.get(k.key)!;
      add(1, Math.min(0, o), Math.max(0, o));
      cs[i]!.forEach((x, g) => { if (x) add(g + 2, x[0] + o, x[1] + o); });
    });
    contour.set(n.key, c);
    return c;
  };
  const c = measure(root);
  const span = c.filter((x) => !!x), gens = Math.ceil(c.length / 2);
  const top = m.pad - Math.min(...span.map((x) => x[0]));
  const X = (g: number) => m.pad + g * (m.cardW + m.gapX);
  const boxes = new Map<string, Box>();
  const edges: Edge[] = [];
  const put = (n: Node, y: number) => {
    const h = m.height(n.key);
    boxes.set(n.key, { key: n.key, x: X(n.gen), y: y - h / 2, w: m.cardW, h, node: n });
    const x = X(n.gen) + m.cardW, mid = x + m.gapX / 2;
    for (const k of n.kids) {
      const ky = y + dy.get(k.key)!;
      const q = Math.min(10, Math.abs(ky - y)), v = ky < y ? -1 : 1;
      edges.push({
        key: k.key, from: n.key, to: k.key, toId: k.id, soft: !!k.soft && k.soft !== 'confirmed' && k.soft !== 'family',
        d: `M${x} ${y}H${mid - q}Q${mid} ${y} ${mid} ${y + v * q}V${ky - v * q}Q${mid} ${ky} ${mid + q} ${ky}H${x + m.gapX}`,
      });
      put(k, ky);
    }
  };
  put(root, top);
  return { boxes, edges, w: X(gens - 1) + m.cardW + m.pad, h: Math.max(...span.map((x) => x[1])) + top + m.pad, gens };
}

/** Скільки предків сховано за згорнутою гілкою. */
export function hiddenAbove(ix: Index, id: Id, seen = new Set<Id>([id])): number {
  let n = 0;
  for (const l of mainParents(ix, id)) if (!seen.has(l.parent!)) { seen.add(l.parent!); n += 1 + hiddenAbove(ix, l.parent!, seen); }
  return n;
}
