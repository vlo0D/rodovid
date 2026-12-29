import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import type { Id } from '../core/types';
import { t } from '../i18n';
import { Icon, useCtx } from './kit';
import { useZoomGestures } from './zoom';

/** Що спільне в усіх схем: рамки з місцем і розміром. */
export interface Flat { boxes: Map<string, { key: string; x: number; y: number; w: number; h: number }>; /** Ряди поколінь, згори вниз. */ bands?: { y: number; h: number }[]; w: number; h: number }
type Els = RefObject<Map<string, HTMLElement>>;
const Z = [0.25, 1.6] as const;
/** Знизу на телефоні лежить перемикач вигляду: під ним нікого не ховаємо. */
const keepOff = (b: HTMLElement) => { const m = document.querySelector('.mode')?.getBoundingClientRect(), v = b.getBoundingClientRect(); return m && m.top > v.top + v.height / 2 && m.top < v.bottom ? v.bottom - m.top + 8 : 0; };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Висоти рамок. Міряємо до показу, тож людина не бачить проміжного стану. */
export function useMeasured(keys: string[], els: Els) {
  const [sizes, setSizes] = useState<ReadonlyMap<string, number>>(new Map());
  useLayoutEffect(() => {
    const next = new Map<string, number>();
    for (const k of keys) next.set(k, els.current.get(k)?.offsetHeight ?? 100);
    if (next.size !== sizes.size || [...next].some(([k, h]) => sizes.get(k) !== h)) setSizes(next);
  });
  useEffect(() => { void document.fonts?.ready.then(() => setSizes(new Map())); }, []);
  return { sizes, measured: keys.every((k) => sizes.has(k)) };
}

/**
 * Поле, яким рухають дерево: прокрутка, перетягування, масштаб і перехід до людини. Самі картки малює схема.
 * start — рамка, з якої відкриваємо, near — та, що має бути поруч цілою; own — рамка людини; find — що показати, коли до людини переходять.
 */
export function Board({ lay, els, measured, start, near, middle, own, find, onKeys, onMove, top, back, children }: {
  lay: Flat; els: Els; measured: boolean; start: string; /** Рамка, яку теж хочеться бачити цілою: батьки. */ near?: string; middle?: boolean; own: (id: Id) => string | undefined; find: (id: Id) => HTMLElement | undefined;
  onKeys: (e: KeyboardEvent<HTMLDivElement>) => void; onMove?: (x: number) => void; top?: ReactNode; back?: (pad: { x: number; y: number }) => ReactNode; children: ReactNode;
}) {
  const { ui } = useCtx();
  const box = useRef<HTMLDivElement>(null);
  const [port, setPort] = useState({ w: innerWidth, h: innerHeight });
  const prev = useRef<{ lay: Flat; zoom: number; own: typeof own } | null>(null);
  /** Порожнє поле довкола, щоб будь-яку картку можна було втримати на місці. */
  const pad = useRef({ x: innerWidth, y: innerHeight });
  const head = () => { if (box.current) onMove?.(pad.current.x - box.current.scrollLeft); };
  useEffect(() => {
    const r = new ResizeObserver(() => { const b = box.current!; setPort({ w: b.clientWidth, h: b.clientHeight }); });
    r.observe(box.current!);
    return () => r.disconnect();
  }, []);

  const lastZoom = useRef(ui.zoom);
  /** Ставить початкову рамку так, щоб видно було і її, і предків над нею. */
  const place = (z: number) => {
    const b = box.current!, r = lay.boxes.get(start)!;
    if (!middle) { b.scrollLeft = pad.current.x; b.scrollTop = pad.current.y + (r.y + r.h / 2) * z - b.clientHeight / 2; return; }
    let x = (r.x + r.w / 2) * z - b.clientWidth / 2;
    const n = near && lay.boxes.get(near);
    if (n) x = Math.max((r.x + r.w) * z + 8 - b.clientWidth, Math.min(r.x * z - 8, Math.max((n.x + n.w) * z + 8 - b.clientWidth, Math.min(x, n.x * z - 8))));
    b.scrollLeft = pad.current.x + x;
    // Усе дерево вміщається — стоїть посередині; ні — згори цілий ряд, найвищий із тих, з якими «Ви» ще видно
    const all = lay.h * z, free = b.clientHeight - keepOff(b), low = Math.max(r.y, r.y + r.h - free / z);
    const row = lay.bands?.find((x) => (r.y + Math.min(r.h, 170) - x.y) * z <= free)?.y ?? low;
    b.scrollTop = pad.current.y + (all <= free ? (all - free) / 2 : row * z);
  };
  // INV-1: картка дії лишається в тій самій точці, решта розсувається довкола
  useLayoutEffect(() => {
    if (!measured) return;
    const b = box.current!, was = prev.current;
    prev.current = { lay, zoom: ui.zoom, own };
    if (!was) { place(ui.zoom); head(); return; } // повний розмір: зменшений текст важко читати, а «Умістити на екран» поруч
    if (was.lay === lay) return;
    const key = anchorKey(was, lay, b, ui.anchor.current, pad.current);
    if (!key) return;
    const a = was.lay.boxes.get(key)!, z = lay.boxes.get(key)!;
    const dx = z.x - a.x, dy = z.y - a.y;
    // Навіть «на нуль» запис прокрутки обірвав би плавний рух до людини
    if (dx) b.scrollLeft += dx * ui.zoom;
    if (dy) b.scrollTop += dy * ui.zoom;
    if (calm()) return;
    for (const [k, n] of lay.boxes) {
      const e = els.current.get(k), p = was.lay.boxes.get(k);
      if (!e) continue;
      if (!p) { e.animate([{ opacity: 0 }, { opacity: 1 }], 220); continue; }
      const mx = p.x + dx - n.x, my = p.y + dy - n.y;
      if (Math.abs(mx) + Math.abs(my) > 1) e.animate([{ transform: `translate(${mx}px,${my}px)` }, { transform: 'none' }], { duration: 230, easing: 'ease-out' });
    }
    b.querySelector('.edges')?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], 300);
  }, [lay, measured]);

  // Масштаб тримає точку під курсором або середину
  const zoomAt = useRef<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const b = box.current!, k = ui.zoom / lastZoom.current;
    if (k !== 1) {
      const c = zoomAt.current ?? { x: b.clientWidth / 2, y: b.clientHeight / 2 };
      const x = (b.scrollLeft + c.x - pad.current.x) * k - c.x + pad.current.x, y = (b.scrollTop + c.y - pad.current.y) * k - c.y + pad.current.y;
      b.scrollLeft = x; b.scrollTop = y;
    }
    lastZoom.current = ui.zoom;
    zoomAt.current = null;
    head();
  }, [ui.zoom]);
  const zoomTo = (z: number, at?: { x: number; y: number }) => { zoomAt.current = at ?? null; ui.setZoom(Math.min(Z[1], Math.max(Z[0], z))); };
  useZoomGestures(box, ui.zoom, zoomTo);

  // Перетягування мишею; до 5 px це ще натискання
  const drag = useRef<{ x: number; y: number; l: number; t: number; on: boolean } | null>(null);
  const moved = useRef(false);

  // Рух дерева лише у двох випадках: картку закрито або людина поза екраном
  const fresh = useRef(true), shown = useRef(0);
  useLayoutEffect(() => {
    if (!measured) return;
    // Щойно відкрита схема (поворот телефона, повернення з розділу) стає на людину одразу, без руху
    const jump = fresh.current || calm();
    fresh.current = false;
    // До кожної людини переходимо раз: нові картки перемірюють схему, та старий перехід не повторюється
    if (!ui.target || ui.target.n === shown.current) return;
    const { id, far } = ui.target, e = find(id);
    if (!e) return;
    shown.current = ui.target.n;
    const card = e.closest('.row,.cell') ?? e.closest('.card') ?? e;
    const b = box.current!, r = card.getBoundingClientRect(), v = b.getBoundingClientRect();
    const side = document.querySelector('.panel')?.getBoundingClientRect();
    // Панель збоку закриває праву частину, аркуш на телефоні — низ
    const sheet = !!side && side.width > innerWidth - 40;
    const right = side && !sheet && side.left < v.right ? side.left : v.right, bottom = sheet ? Math.min(side.top, v.bottom) : v.bottom;
    let dx = 0, dy = 0;
    // Натиснуту картку видно хоча б частково, тож угору-вниз дерево стоїть (INV-1)
    const seen = Math.min(r.bottom, bottom) - Math.max(r.top, v.top) >= Math.min(r.height, 40);
    const out = r.right > right || r.left < v.left || (far ? r.bottom > bottom || r.top < v.top : !seen);
    if (far) { card.classList.add('flash'); setTimeout(() => card.classList.remove('flash'), 1500); }
    if (!out) return;
    if (far) { dx = (r.left + r.right) / 2 - (v.left + right) / 2; dy = (r.top + r.bottom) / 2 - (v.top + bottom) / 2; if (r.height > bottom - v.top) dy = r.top - v.top - 12; if (r.width > right - v.left) dx = r.left - v.left - 12; }
    else {
      if (r.right > right - 12) dx = Math.min(r.right - right + 12, r.left - v.left - 12); else if (r.left < v.left) dx = r.left - v.left - 12;
      if (seen) dy = 0; else if (r.bottom > bottom - 12) dy = Math.min(r.bottom - bottom + 12, r.top - v.top - 12); else if (r.top < v.top) dy = r.top - v.top - 12;
    }
    b.scrollBy({ left: dx, top: dy, behavior: jump ? 'auto' : 'smooth' });
  }, [ui.target, measured]);

  const fit = () => {
    // Кнопка «ще N» виступає за останні картки, а на телефоні поля вузькі
    const b = box.current!, w = lay.w + (middle || innerWidth >= 700 ? 0 : 28), z = Math.min(1, Math.max(Z[0], Math.min(b.clientWidth / w, (b.clientHeight - (middle ? keepOff(b) : 0)) / lay.h)));
    lastZoom.current = z;
    ui.setZoom(z);
    requestAnimationFrame(() => {
      place(z);
      if (!middle || w * z <= b.clientWidth) b.scrollLeft = pad.current.x - Math.max(0, (b.clientWidth - w * z) / 2);
      if (!middle && lay.h * z <= b.clientHeight) b.scrollTop = pad.current.y - (b.clientHeight - lay.h * z) / 2;
    });
  };
  const release = (e: React.PointerEvent<HTMLElement>) => { drag.current = null; e.currentTarget.classList.remove('drag'); };

  return (
    <div className={`scheme${middle ? ' rows' : ''}`}>
      {top}
      <div className="scroll" ref={box} onScroll={head} onKeyDown={onKeys}
        onPointerDown={(e) => { moved.current = false; if (e.pointerType === 'mouse' && e.button === 0) drag.current = { x: e.clientX, y: e.clientY, l: e.currentTarget.scrollLeft, t: e.currentTarget.scrollTop, on: false }; }}
        onPointerMove={(e) => { const d = drag.current; if (!d) return; const x = e.clientX - d.x, y = e.clientY - d.y; if (!d.on && Math.hypot(x, y) < 5) return; if (!d.on) { d.on = moved.current = true; e.currentTarget.classList.add('drag'); e.currentTarget.setPointerCapture(e.pointerId); } e.currentTarget.scrollLeft = d.l - x; e.currentTarget.scrollTop = d.t - y; }}
        onPointerUp={release} onPointerCancel={release}
        onClickCapture={(e) => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false; } }}>
        <div className="size" style={{ width: lay.w * ui.zoom + 2 * pad.current.x + Math.max(0, port.w - innerWidth), height: lay.h * ui.zoom + 2 * pad.current.y }}>
          {measured && back?.(pad.current)}
          <div className="layer" style={{ transform: `translate(${pad.current.x}px,${pad.current.y}px) scale(${ui.zoom})`, visibility: measured ? undefined : 'hidden' }}>{children}</div>
        </div>
      </div>
      <div className="seg zoom" role="group" aria-label={t.tree.zoom}>
        <button aria-label={t.tree.zoomOut} title={t.tree.zoomOut} onClick={() => zoomTo(ui.zoom / 1.2)}>−</button><button aria-label={t.tree.zoomIn} title={t.tree.zoomIn} onClick={() => zoomTo(ui.zoom * 1.2)}>+</button><button aria-label={t.tree.fit} title={t.tree.fit} onClick={fit}><Icon name="fit" /></button>
      </div>
    </div>
  );
}

/** Картка дії; якщо її вже немає або її не видно — найближча до неї, що лишилася. */
function anchorKey(was: { lay: Flat; zoom: number; own: (id: Id) => string | undefined }, now: Flat, b: HTMLElement, id: Id | null, pad: { x: number; y: number }): string | undefined {
  const k = id ? was.own(id) : undefined, own = k ? was.lay.boxes.get(k) : undefined;
  if (own && now.boxes.has(own.key)) return own.key;
  const cx = own ? own.x + own.w / 2 : (b.scrollLeft + b.clientWidth / 2 - pad.x) / was.zoom, cy = own ? own.y : (b.scrollTop + b.clientHeight / 2 - pad.y) / was.zoom;
  const far = (p: { x: number; y: number; w: number }) => Math.hypot(p.x + p.w / 2 - cx, p.y - cy);
  return [...was.lay.boxes.values()].filter((x) => now.boxes.has(x.key)).sort((p, q) => far(p) - far(q))[0]?.key;
}
