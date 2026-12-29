import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { Material } from '../core/types';
import { store } from '../data/store';
import { t } from '../i18n';
import { Picture } from './kit';
import { openPdf, pageImage, PDF } from './pdf';
import { useZoomGestures, type Point } from './zoom';

/**
 * Скан: спершу видно весь, посередині. Торкнутися — збільшити саме це місце, ще раз — знову весь.
 * Вузька вирізка одного запису не лишає порожнього поля на телефоні: вікно підлаштовується під неї.
 */
export function Scan({ m, region }: { m: Material; region?: { x: number; y: number; w: number; h: number } }) {
  const box = useRef<HTMLDivElement>(null), pic = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; most: number } | null>(null);
  const [port, setPort] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const doc = m.file?.kind === 'stored' && PDF ? m.file.doc : undefined, pages = (doc && m.file?.kind === 'stored' && m.file.pages) || 1;
  const [n, setN] = useState(1), turn = (to: number) => { setZoom(1); setN(to); };
  // Розмір знає лише сама картинка: для фото він з'являється після завантаження
  const measure = () => {
    const e = pic.current?.querySelector<HTMLImageElement | SVGSVGElement>('img,svg');
    // Поки наступна сторінка малюється, вікно лишається таким, як було
    if (!e && n > 1) return;
    const s = !e ? null : e instanceof SVGSVGElement ? { w: e.viewBox.baseVal.width, h: e.viewBox.baseVal.height, most: Infinity } : e.naturalWidth ? { w: e.naturalWidth, h: e.naturalHeight, most: e.naturalWidth * 2 } : null;
    if (s?.w !== size?.w || s?.h !== size?.h) setSize(s);
  };
  useLayoutEffect(measure);
  useEffect(() => {
    const b = box.current!, r = new ResizeObserver(() => { if (!b.classList.contains('on')) setPort({ w: b.offsetWidth, h: b.offsetHeight }); });
    r.observe(b);
    return () => r.disconnect();
  }, []);
  const base = size ? Math.max(1, Math.min(port.w, port.h * (size.w / size.h), size.most)) : port.w;
  const near = size ? Math.min(5, Math.max(2, (size.most === Infinity ? size.w : size.most / 2) / base)) : 1, most = near * 2;

  // Точка картинки, яку збільшують, лишається під пальцем
  const hold = useRef<{ fx: number; fy: number; at?: Point } | null>(null);
  const zoomTo = (z: number, at?: Point) => {
    const r = box.current!.getBoundingClientRect(), p = pic.current!.getBoundingClientRect(), c = at ?? { x: r.width / 2, y: r.height / 2 };
    hold.current = { fx: Math.min(1, Math.max(0, (r.left + c.x - p.left) / p.width)), fy: Math.min(1, Math.max(0, (r.top + c.y - p.top) / p.height)), ...(at ? { at } : {}) };
    setZoom(Math.min(most, Math.max(1, z)));
  };
  useLayoutEffect(() => {
    const h = hold.current, b = box.current!;
    hold.current = null;
    if (!h) return;
    const r = b.getBoundingClientRect(), p = pic.current!.getBoundingClientRect(), c = h.at ?? { x: r.width / 2, y: r.height / 2 };
    b.scrollLeft += p.left + h.fx * p.width - r.left - c.x;
    b.scrollTop += p.top + h.fy * p.height - r.top - c.y;
  }, [zoom]);
  useZoomGestures(box, zoom, zoomTo);

  const drag = useRef<{ x: number; y: number; l: number; t: number } | null>(null), moved = useRef(false);
  const end = () => { drag.current = null; };
  return (
    <div className={`img${zoom > 1 ? ' big' : ''}${pages > 1 ? ' paged' : ''}`} style={size ? { ['--fit' as string]: `${(100 * size.h) / size.w}vw` } : undefined}>
      <div className={`pan${zoom > 1 ? ' on' : ''}`} ref={box} tabIndex={0} role="group" aria-label={m.title} onLoadCapture={measure}
        onPointerDown={(e) => { moved.current = false; if (e.pointerType === 'mouse' && e.button === 0 && zoom > 1) drag.current = { x: e.clientX, y: e.clientY, l: e.currentTarget.scrollLeft, t: e.currentTarget.scrollTop }; }}
        onPointerMove={(e) => { const d = drag.current; if (!d) return; const x = e.clientX - d.x, y = e.clientY - d.y; if (!moved.current && Math.hypot(x, y) < 5) return; if (!moved.current) { moved.current = true; e.currentTarget.setPointerCapture(e.pointerId); } e.currentTarget.scrollLeft = d.l - x; e.currentTarget.scrollTop = d.t - y; }}
        onPointerUp={end} onPointerCancel={end}
        onClick={(e) => { if (moved.current || !size || (e.target as HTMLElement).closest('button')) return; const r = e.currentTarget.getBoundingClientRect(); zoomTo(zoom > 1 ? 1 : near, { x: e.clientX - r.left, y: e.clientY - r.top }); }}>
        <div className="pic" ref={pic} style={size ? { width: base * zoom } : undefined}>{n > 1 && doc ? <Page key={n} doc={doc} n={n} /> : <Picture m={m} region={region} again />}</div>
      </div>
      {pages > 1 && <div className="seg zoom turn" role="group" aria-label={t.mats.pages(pages)}>
        <button aria-label={t.mats.prev} title={t.mats.prev} aria-disabled={n === 1} onClick={() => n > 1 && turn(n - 1)}>‹</button><span aria-live="polite">{t.mats.page(n, pages)}</span><button aria-label={t.mats.next} title={t.mats.next} aria-disabled={n === pages} onClick={() => n < pages && turn(n + 1)}>›</button>
      </div>}
      {size && <div className="seg zoom" role="group" aria-label={t.tree.zoom}>
        <button aria-label={t.mats.zoomIn} title={t.mats.zoomIn} onClick={() => zoomTo(zoom * 1.5)}>+</button>
        {zoom > 1 && <button aria-label={t.mats.zoomOut} title={t.mats.zoomOut} onClick={() => zoomTo(zoom / 1.5 < 1.1 ? 1 : zoom / 1.5)}>−</button>}
      </div>}
    </div>
  );
}

/** Відкритий документ лишається під рукою, доки не відкрили інший: гортати швидше, ніж читати файл щоразу. */
let last: { key: string; doc: Promise<PDFDocumentProxy> } | undefined;
function docOf(key: string) {
  if (last?.key !== key) {
    void last?.doc.then((d) => d.loadingTask.destroy(), () => {});
    const doc = store.repo.getFile(key, store.state.open?.slot).then((b) => { if (!b) throw new Error('gone'); return openPdf(b); });
    last = { key, doc };
    // Не дійшло — наступна спроба починає спочатку
    doc.catch(() => { if (last?.doc === doc) last = undefined; });
  }
  return last!.doc;
}
/** Друга й подальші сторінки PDF: першу вже збережено картинкою. */
function Page({ doc, n }: { doc: string; n: number }) {
  const [url, setUrl] = useState<string | null>(), [again, setAgain] = useState(0);
  useEffect(() => {
    let live = true, made = '';
    setUrl(undefined);
    docOf(doc).then((d) => pageImage(d, n)).then((b) => { if (live) setUrl(made = URL.createObjectURL(b)); }, () => { if (live) setUrl(null); });
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [doc, n, again]);
  if (url) return <img src={url} alt="" />;
  return <span className="nopic">{url === null ? <>{t.mats.failed}<button className="btn" onClick={() => setAgain(again + 1)}>{t.mats.again}</button></> : t.mats.loading}</span>;
}
