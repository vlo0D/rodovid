import { useSyncExternalStore } from 'react';
import { isLocal, type Slot } from '../data/repository';

export type ViewName = 'tree' | 'materials' | 'finds';
/** p — людина в панелі, m — відкритий матеріал, d — діалог. Усе в адресі, тож «Назад» працює завжди (V-3). */
export interface Route { slot?: Slot; view: ViewName; /** Від кого побудовано дерево, якщо не від «Ви». */ c?: string; p?: string; m?: string; d?: string; /** Запрошення до спільного дерева. */ join?: string }
/** panel, layer — скільки кроків історії назад до закритої панелі чи діалогу. */
interface Mark { panel?: number; layer?: number; person?: boolean }

export function parse(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  const [, t, slot, view] = path.split('/');
  const q = new URLSearchParams(query);
  const r: Route = { view: view === 'materials' || view === 'finds' ? view : 'tree' };
  if (t === 't' && slot && (isLocal(slot) || /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(slot))) r.slot = slot;
  if (t === 'join' && /^[\da-f]{32,80}$/.test(slot ?? '')) r.join = slot;
  for (const k of ['c', 'p', 'm', 'd'] as const) { const v = q.get(k); if (v) r[k] = v; }
  return r;
}
export function format(r: Route): string {
  const q = new URLSearchParams();
  for (const k of ['c', 'p', 'm', 'd'] as const) if (r[k]) q.set(k, r[k]!);
  const s = q.toString();
  return `#/${r.join ? `join/${r.join}` : r.slot ? `t/${r.slot}/${r.view}` : ''}${s ? `?${s}` : ''}`;
}

let cur = parse(location.hash);
const subs = new Set<() => void>();
const tell = () => { cur = parse(location.hash); subs.forEach((f) => f()); };
addEventListener('popstate', tell);
addEventListener('hashchange', tell);
export const useRoute = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => cur);
export const route = () => cur;
const mark = (): Mark => (history.state as Mark | null) ?? {};

function write(r: Route, m: Mark, replace = false) {
  const h = format(r);
  try { history[replace ? 'replaceState' : 'pushState'](m, '', h); tell(); } catch { location.hash = h; }
}
export const go = (r: Route) => { if (format(r) !== format(cur)) write(r, {}); };
export const openPerson = (p: string, view = cur.view) => {
  if (cur.p === p && !cur.d && !cur.m && cur.view === view) return;
  const same = !!cur.p && view === cur.view;
  write({ slot: cur.slot, view, c: cur.c, p }, { panel: view === cur.view ? (mark().panel ?? mark().layer ?? 0) + 1 : 1, person: same });
};
export const canStepBack = () => !!cur.p && !!mark().person;
export const back = () => history.back();
export function closePanel() {
  const n = mark().panel;
  if (n) history.go(-n); else write({ slot: cur.slot, view: cur.view, c: cur.c }, {}, true);
}
export const openLayer = (l: Pick<Route, 'd' | 'm'>) => { const { panel, person, layer } = mark(); write({ ...cur, d: undefined, m: undefined, ...l }, { panel: panel ? panel + 1 : undefined, person, layer: (layer ?? 0) + 1 }); };
export function closeLayer() {
  const n = mark().layer;
  if (n) history.go(-n); else write({ ...cur, d: undefined, m: undefined }, mark(), true);
}
/** Замінює крок, не додаючи нового: коли людину видалено або форму збережено. */
export const swap = (r: Partial<Route>) => {
  const n = { ...cur, ...r }, { panel, person, layer } = mark();
  write(n, { ...(n.p ? { panel, person } : {}), ...(n.d || n.m ? { layer } : {}) }, true);
};
