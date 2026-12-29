import { useEffect, useRef, type RefObject } from 'react';

export interface Point { x: number; y: number }
/** Масштаб двома пальцями або Ctrl і коліщатком: однаково на дереві й на скані. at — точка у вікні, яка лишається на місці. */
export function useZoomGestures(box: RefObject<HTMLElement | null>, zoom: number, zoomTo: (z: number, at?: Point) => void) {
  const live = useRef({ zoom, zoomTo });
  live.current = { zoom, zoomTo };
  useEffect(() => {
    const b = box.current!;
    const local = (x: number, y: number) => { const r = b.getBoundingClientRect(); return { x: x - r.left, y: y - r.top }; };
    const wheel = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); live.current.zoomTo(live.current.zoom * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.006)), local(e.clientX, e.clientY)); };
    let pinch: { d: number; z: number } | null = null, frame = 0;
    const dist = (e: TouchEvent) => Math.hypot(e.touches[0]!.clientX - e.touches[1]!.clientX, e.touches[0]!.clientY - e.touches[1]!.clientY);
    const down = (e: TouchEvent) => { pinch = e.touches.length === 2 ? { d: dist(e), z: live.current.zoom } : null; };
    const move = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      if (e.cancelable) e.preventDefault();
      // Пальці рухаються частіше, ніж малюється екран
      const z = (pinch.z * dist(e)) / pinch.d, at = local((e.touches[0]!.clientX + e.touches[1]!.clientX) / 2, (e.touches[0]!.clientY + e.touches[1]!.clientY) / 2);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => live.current.zoomTo(z, at));
    };
    b.addEventListener('wheel', wheel, { passive: false });
    b.addEventListener('touchstart', down, { passive: true });
    b.addEventListener('touchmove', move, { passive: false });
    return () => { cancelAnimationFrame(frame); b.removeEventListener('wheel', wheel); b.removeEventListener('touchstart', down); b.removeEventListener('touchmove', move); };
  }, []);
}
