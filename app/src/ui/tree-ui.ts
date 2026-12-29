import { useRef, useState } from 'react';
import { sibsKey, unionKeyOf } from '../core/kinship';
import { mainParents, unions } from '../core/tree';
import type { Id } from '../core/types';
import type { Open } from '../data/store';

/** Родина — усі рядами поколінь; предки — лише прямі, зліва направо; список — одне під одним. */
export type Look = 'family' | 'scheme' | 'list';
/** Що розгорнуто й куди дивимося. Спільне для всіх виглядів дерева, тож поворот телефона нічого не губить (V-12). */
export interface TreeUi {
  isOpen: (id: Id, gen: number) => boolean;
  toggle: (id: Id, open: boolean) => void;
  /** first — як було від початку, доки людина не торкалася. */
  has: (key: string, first?: boolean) => boolean;
  flip: (key: string, first?: boolean) => void;
  /** Чи відкрито це покоління від початку. */
  first: (gen: number) => boolean;
  /** Відкрити батьків кожного з названих; null — як було спочатку. Братів і сестер не чіпає. */
  openAll: (ids: Id[] | null) => void;
  /** Розгорнути чи згорнути одразу кілька груп; null — як було спочатку. */
  flipAll: (keys: string[], open: boolean | null) => void;
  /** Людина, чию картку тримаємо на місці під час наступної зміни. */
  anchor: { current: Id | null };
  hold: (id?: Id) => void;
  /** Розкрити все потрібне й показати людину, якщо її не видно. */
  reveal: (o: Open, id: Id, far?: boolean) => void;
  target: { id: Id; n: number; far: boolean } | null;
  zoom: number;
  setZoom: (z: number) => void;
  look: Look;
  setLook: (v: Look) => void;
  /** Перед оновленням сторінки: щоб розгорнуті гілки й масштаб лишилися. */
  keep: () => void;
}

/** Дерево від іншої людини починається з її дітей: їхні імена видно одразу. */
const below = (o: Open | null) => (!o || o.root === o.tree.me ? [] : unions(o.ix, o.root).map((u) => unionKeyOf(u.id)));
const on = (keys: string[]) => keys.map((k) => [k, true] as const);

const LOOK = 'rodovid.look';
const picked = (): Look => { try { const v = localStorage.getItem(LOOK); return v === 'scheme' || v === 'list' ? v : 'family'; } catch { return 'family'; } };

const VIEW = 'rodovid.view';
interface Kept { open: [Id, boolean][]; exp: [string, boolean][]; zoom: number }
const kept = (): Kept | null => { try { const v = sessionStorage.getItem(VIEW); sessionStorage.removeItem(VIEW); return v ? JSON.parse(v) as Kept : null; } catch { return null; } };

export function useTreeUi(o: Open | null, wide: boolean): TreeUi {
  const gens = wide ? 4 : 3;
  const [was] = useState(kept);
  const [open, setOpen] = useState<ReadonlyMap<Id, boolean>>(() => new Map(was?.open));
  const [exp, setExp] = useState<ReadonlyMap<string, boolean>>(() => new Map(was?.exp ?? on(below(o))));
  const [target, setTarget] = useState<TreeUi['target']>(null);
  const [zoom, setZoom] = useState(was?.zoom ?? 1);
  // Вибір пам'ятає пристрій: хто на телефоні обрав список, той і завтра побачить список
  const [look, put] = useState(picked);
  const setLook = (v: Look) => { put(v); try { localStorage.setItem(LOOK, v); } catch { /* лишиться до закриття вкладки */ } };
  const anchor = useRef<Id | null>(null);
  // Дерево від іншої людини відкривається читабельним, навіть якщо попереднє щойно зменшили до краю
  const [from, setFrom] = useState(o?.root);
  if (o && o.root !== from) { setFrom(o.root); if (zoom < 0.7) setZoom(1); setExp((s) => new Map([...s, ...on(below(o))])); }
  const first = (gen: number) => gen === 0 || gen < gens - 1;
  const isOpen = (id: Id, gen: number) => open.get(id) ?? (gen === 0 || (first(gen) && !!o && mainParents(o.ix, id).length > 0));
  const has = (k: string, was = false) => exp.get(k) ?? was;
  return {
    keep: () => { try { sessionStorage.setItem(VIEW, JSON.stringify({ open: [...open], exp: [...exp], zoom } satisfies Kept)); } catch { /* дерево відкриється як від початку */ } },
    isOpen, zoom, setZoom, look, setLook, target, anchor, has,
    toggle: (id, v) => { anchor.current = id; setOpen((m) => new Map(m).set(id, v)); },
    flip: (k, was = false) => setExp((s) => new Map(s).set(k, !(s.get(k) ?? was))),
    first,
    openAll: (ids) => setOpen(new Map(ids?.map((id) => [id, true]))),
    flipAll: (ks, v) => setExp((s) => { const n = new Map(s); for (const k of ks) if (v === null) n.delete(k); else n.set(k, v); return n; }),
    hold: (id) => { anchor.current = id ?? null; },
    reveal: (cur, id, far = true) => {
      const p = cur.at.place.get(id);
      if (!p) return;
      // Натиснуту картку вже видно: розкривати нічого, хоч би де вона стояла
      if (far || !document.querySelector(`.body main [data-p="${CSS.escape(id)}"]`)) {
        const path = cur.at.path.get(p.host) ?? [], up = look === 'family' && p.open[0] === sibsKey(p.host) ? path : path.slice(0, -1);
        setOpen((m) => { const n = new Map(m); up.forEach((x) => n.set(x, true)); return n; });
        if (p.open.some((k) => !has(k))) setExp((s) => new Map([...s, ...on(p.open)]));
      }
      // Перехід до людини на дрібній схемі: робимо картки читабельними
      if (far) setZoom((z) => (z < 0.7 ? 0.8 : z));
      setTarget((x) => ({ id, n: (x?.n ?? 0) + 1, far }));
    },
  };
}
