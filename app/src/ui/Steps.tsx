import { useLayoutEffect, useMemo, useRef } from 'react';
import { buildNodes, type Node } from '../core/layout';
import { face, mainParents } from '../core/tree';
import type { Id } from '../core/types';
import { t } from '../i18n';
import { CardBody } from './Card';
import { named, useCtx, useGhost } from './kit';
import { branches, findCount } from './Scheme';

/** Те саме дерево сходинками: телефон, а на комп'ютері кнопка «Списком». */
export function Steps({ sel, onPick, onFinds, onAdd }: { sel?: Id; onPick: (id: Id, host: Id) => void; onFinds: () => void; onAdd: (kind: string, id: Id) => void }) {
  const { o, ui } = useCtx(), ghost = useGhost();
  const root = useMemo(() => buildNodes(o.ix, o.root, { fixed: !o.can.edit, isOpen: ui.isOpen }), [o, ui]);
  const box = useRef<HTMLDivElement>(null);
  const tops = useRef(new Map<Id, number>());
  const branch = useMemo(() => branches(o), [o]);

  // INV-1 на телефоні: картка дії не зсувається, навіть якщо щось змінилося вище
  useLayoutEffect(() => {
    const b = box.current!, now = new Map<Id, number>();
    b.querySelectorAll<HTMLElement>('[data-step]').forEach((e) => { if (!now.has(e.dataset.step!)) now.set(e.dataset.step!, e.offsetTop); });
    const was = tops.current;
    if (was.size) {
      const id = ui.anchor.current && was.has(ui.anchor.current) && now.has(ui.anchor.current) ? ui.anchor.current
        : [...was].filter(([k, y]) => now.has(k) && y >= b.scrollTop - 40).sort((p, q) => p[1] - q[1])[0]?.[0];
      if (id) { const d = now.get(id)! - was.get(id)!; if (d) b.scrollTop += d; }
    }
    tops.current = now;
  });

  useLayoutEffect(() => {
    if (!ui.target) return;
    const { id, far } = ui.target, b = box.current!;
    const wrap = b.querySelector(`[data-step="${CSS.escape(o.at.place.get(id)?.host ?? '')}"]`);
    const e = wrap?.querySelector(`[data-p="${CSS.escape(id)}"]`) ?? wrap;
    if (!e) return;
    const r = (e.closest('.row') ?? e).getBoundingClientRect(), v = b.getBoundingClientRect();
    const sheet = document.querySelector('.panel')?.getBoundingClientRect();
    const covers = sheet && sheet.width > innerWidth - 40;
    const bottom = covers ? sheet.top : v.bottom;
    // Панель знизу: завжди лишаємо видимим рядок з іменем
    const need = Math.min(r.height, 64);
    let dy = 0;
    const seen = Math.min(r.bottom, bottom) - Math.max(r.top, v.top) >= Math.min(r.height, 44);
    if (r.top < v.top) dy = seen && !far ? 0 : r.top - v.top - 10;
    else if (r.top + need > bottom) dy = r.top + need - bottom + 14;
    if (far) { const c = e.closest('.row') ?? e.closest('.step'); c?.classList.add('flash'); setTimeout(() => c?.classList.remove('flash'), 1500); }
    if (!dy) return;
    if (far) dy = r.top - v.top - 14;
    b.scrollBy({ top: Math.min(dy, r.top - v.top - 6), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [ui.target]);

  const item = (n: Node) => {
    if (n.ghost) { const g = n.ghost; return <li key={n.key}><button className="ghost" onClick={() => onAdd(g.kind, g.of)}>{ghost(g)}</button></li>; }
    const id = n.id!, known = mainParents(o.ix, id).length > 0;
    return (
      <li key={n.key}>
        <div className={`step b${branch(id)}${sel === id ? ' sel' : ''}`} data-step={id}>
          <CardBody id={id} sel={sel} active kin repeat={n.repeat} finds={findCount(o, id)} onPick={onPick} onFinds={onFinds} />
          {!n.repeat && n.gen > 0 && (known || o.can.edit) && <button className="tg up" aria-expanded={n.kids.length > 0} aria-label={`${known ? t.tree.parents : n.kids.length ? t.tree.hideAdd : t.tree.addParents}: ${named(face(o.ix, id).name)}`} onClick={() => ui.toggle(id, !n.kids.length)}>{known ? t.tree.parents : n.kids.length ? t.tree.hideAdd : t.tree.addParents}</button>}
        </div>
        {n.kids.length > 0 && <ul className={`up b${branch(id)}${n.gen < 4 ? ' in' : ''}`}>{n.kids.map(item)}</ul>}
      </li>
    );
  };
  return <div className="steps" ref={box}><ul aria-label={t.tree.label}>{item(root)}</ul></div>;
}
