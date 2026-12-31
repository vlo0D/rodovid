import { useMemo, useRef, useState } from 'react';
import { buildNodes, flat, hiddenAbove, layout, type Node } from '../core/layout';
import { face, mainParents } from '../core/tree';
import type { Id } from '../core/types';
import { t } from '../i18n';
import { Board, useMeasured } from './Board';
import { CardBody } from './Card';
import { named, short, useCtx, useGhost } from './kit';

/** Три покоління вміщаються поруч із панеллю вже на екрані 1280 px, тож натиснути діда можна без зсуву дерева. */
const WIDE = { cardW: 252, gapX: 44, gapY: 14, pad: 24 };
/** На телефоні картки вужчі, а письмо те саме: поруч видно два покоління цілком. */
const PHONE = { cardW: 154, gapX: 24, gapY: 10, pad: 12 };

/** Чотири гілки: дід і бабуся з кожного боку. Повертає номер гілки за шляхом до людини. */
export function branches(o: ReturnType<typeof useCtx>['o']) {
  const heads = [...o.at.path.entries()].filter(([, p]) => p.length === 3).map(([id]) => id);
  return (id: Id | null) => (id ? heads.indexOf(o.at.path.get(id)?.[2] ?? '') : -1);
}
export function findCount(o: ReturnType<typeof useCtx>['o'], id: Id): number {
  return Object.values(o.tree.proposals).filter((p) => p.items.some((i) => i.person === id && i.state === 'pending')).length;
}

/** Лише предки, зліва направо: дві картки поруч тут завжди батько й мати. Брати й сестри — списком усередині картки. */
export function Scheme({ wide, sel, onPick, onFinds, onAdd }: { wide: boolean; sel?: Id; onPick: (id: Id, host: Id) => void; onFinds: () => void; onAdd: (kind: string, id: Id) => void }) {
  const { o, ui } = useCtx(), ghost = useGhost(), M = wide ? WIDE : PHONE;
  const root = useMemo(() => buildNodes(o.ix, o.root, { fixed: !o.can.edit, isOpen: ui.isOpen }), [o, ui]);
  const nodes = useMemo(() => flat(root), [root]);
  const els = useRef(new Map<string, HTMLElement>()), cols = useRef<HTMLDivElement>(null);
  const { sizes, measured } = useMeasured(nodes.map((n) => n.key), els);
  const lay = useMemo(() => layout(root, { ...M, height: (k) => sizes.get(k) ?? 100 }), [root, sizes, M]);
  const [focus, setFocus] = useState('r');
  const branch = useMemo(() => branches(o), [o]);
  const lit = useMemo(() => new Set(sel ? o.at.path.get(o.at.place.get(sel)?.host ?? '') : []), [o, sel]);

  const own = (id: Id) => nodes.find((n) => n.id === id)?.key;
  // Власна картка, інакше рядок у чиїйсь картці, інакше картка найближчого предка
  const find = (id: Id) => {
    const cardOf = (p?: Id) => els.current.get((p && own(p)) ?? ''), inside = (w?: HTMLElement) => w?.querySelector<HTMLElement>(`[data-p="${CSS.escape(id)}"]`) ?? undefined;
    const card = cardOf(id), host = cardOf(o.at.place.get(id)?.host);
    return card ? inside(card) ?? card : inside(host) ?? [...els.current.values()].map(inside).find(Boolean) ?? host;
  };

  const keys = (e: React.KeyboardEvent) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('[data-key]');
    if (!card || !(e.target as HTMLElement).matches('.main, .ghost')) return;
    const k = card.dataset.key!, me = lay.boxes.get(k);
    if (!me) return;
    let to: string | undefined;
    if (e.key === 'ArrowRight') to = me.node.kids[0]?.key;
    else if (e.key === 'ArrowLeft') to = lay.edges.find((x) => x.to === k)?.from;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const down = e.key === 'ArrowDown';
      to = [...lay.boxes.values()].filter((x) => x.node.gen === me.node.gen && (down ? x.y > me.y : x.y < me.y)).sort((a, z) => (down ? a.y - z.y : z.y - a.y))[0]?.key;
    } else if (e.key === 'Home') to = 'r';
    else return;
    e.preventDefault();
    if (!to) return;
    setFocus(to);
    const el = els.current.get(to);
    (el?.querySelector<HTMLElement>('.main') ?? el)?.focus();
  };
  const activeKey = lay.boxes.has(focus) ? focus : 'r';

  const item = (n: Node) => {
    const b = lay.boxes.get(n.key)!, style = { left: b.x, top: b.y, width: M.cardW };
    const ref = (e: HTMLElement | null) => { if (e) els.current.set(n.key, e); else els.current.delete(n.key); };
    if (n.ghost) {
      const g = n.ghost;
      return <li key={n.key}><button ref={ref} data-key={n.key} className="ghost" style={style} tabIndex={activeKey === n.key || g.of === o.root ? 0 : -1} onFocus={() => setFocus(n.key)} onClick={() => onAdd(g.kind, g.of)}>{ghost(g)}</button></li>;
    }
    const id = n.id!, br = branch(id);
    const hidden = n.kids.length ? 0 : hiddenAbove(o.ix, id);
    const known = mainParents(o.ix, id).length > 0;
    return (
      <li key={n.key}>
        <div ref={ref} data-key={n.key} className={`card b${br}${sel === id ? ' sel' : ''}${lit.has(id) ? ' lit' : ''}`} style={style} onFocus={() => setFocus(n.key)}>
          <CardBody id={id} sel={sel} active={activeKey === n.key} repeat={n.repeat} finds={findCount(o, id)} onPick={onPick} onFinds={onFinds} />
        </div>
        {!n.repeat && n.gen > 0 && (known || (o.can.edit && !n.kids.length)) && (
          <button className={`more${n.kids.length ? '' : known ? ' closed' : ' plus'}`} style={{ left: b.x + M.cardW, top: b.y + b.h / 2 }} tabIndex={activeKey === n.key ? 0 : -1} aria-expanded={n.kids.length > 0}
            aria-label={`${n.kids.length ? t.tree.less : known ? `${t.tree.more(hidden)}, ${t.tree.moreWhy(hidden).toLowerCase()}` : t.tree.addParents}: ${named(face(o.ix, id).name)}`} onClick={() => ui.toggle(id, !n.kids.length)}>
            {n.kids.length ? '‹' : known ? t.tree.more(hidden) : '+'}
          </button>
        )}
        {n.kids.length > 0 && <ul>{n.kids.map(item)}</ul>}
      </li>
    );
  };

  return (
    <Board lay={lay} els={els} measured={measured} start="r" own={own} find={find} onKeys={keys} onMove={(x) => { if (cols.current) cols.current.style.transform = `translateX(${x}px)`; }}
      top={<div className="colbar" aria-hidden="true"><div ref={cols} className="cols">{Array.from({ length: lay.gens }, (_, g) => <div key={g} style={{ left: (M.pad + g * (M.cardW + M.gapX)) * ui.zoom, width: (M.cardW + M.gapX - 8) * ui.zoom }}>{g === 0 && o.root !== o.tree.me ? short(face(o.ix, o.root).name) : t.tree.gens[g] ?? t.tree.gen(g + 1)}</div>)}</div></div>}>
      <svg className="edges" width="1" height="1" aria-hidden="true">{lay.edges.map((e) => <path key={e.key} d={e.d} className={`b${branch(e.toId)}${e.soft ? ' soft' : ''}${e.toId && lit.has(e.toId) ? ' lit' : ''}`} />)}</svg>
      <ul aria-label={t.tree.label}>{item(root)}</ul>
    </Board>
  );
}
