import { memo, useMemo, useRef, useState } from 'react';
import { buildFamily, layoutFamily, type Cell, type Column, type Fold, type Unit } from '../core/family';
import { bornAs, face, mainParents } from '../core/tree';
import type { Id } from '../core/types';
import { t } from '../i18n';
import { Board, useMeasured } from './Board';
import { sibText } from './Card';
import { given, hollow, lifeYears, Mark, named, short, unionTitle, useCtx, useGhost, useKin } from './kit';
import { Icon } from './parts';
import { branches, findCount } from './Scheme';

const WIDE = { cardW: 168, gap: 14, far: 40, head: 44, pad: 24 };
/** На телефоні поруч видно три картки, а письмо те саме. */
const PHONE = { cardW: 132, gap: 10, far: 26, head: 36, pad: 14 };

/**
 * Дерево вшир: покоління рядами, предки вгорі, діти внизу. Подружжя — одна рамка, брати й сестри — окремі, тож їх не сплутати.
 */
export function Family({ wide, sel, onPick, onFinds, onAdd }: { wide: boolean; sel?: Id; onPick: (id: Id, host: Id) => void; onFinds: () => void; onAdd: (kind: string, id: Id) => void }) {
  const { o, ui } = useCtx(), ghost = useGhost(), words = useKin(), M = wide ? WIDE : PHONE;
  const fam = useMemo(() => buildFamily(o.ix, o.root, { fixed: !o.can.edit, parents: ui.isOpen, has: ui.has }), [o, ui]);
  const els = useRef(new Map<string, HTMLElement>());
  const { sizes, measured } = useMeasured(fam.units.map((u) => u.key), els);
  const lay = useMemo(() => layoutFamily(fam, { ...M, height: (k) => sizes.get(k) ?? 100 }), [fam, sizes, M]);
  const branch = useMemo(() => branches(o), [o]);
  const start = useMemo(() => fam.units.find((u) => u.row === 0 && u.cols[0]!.cells[0]!.id === o.root)!.key, [fam]);
  const near = useMemo(() => fam.fams.find((f) => f.kids.some((k) => k.unit === start))?.from, [fam, start]);
  const [focus, setFocus] = useState('');
  // Шлях від вибраної людини до того, від кого дерево
  const lit = useMemo(() => new Set(sel ? [sel, ...(o.at.path.get(o.at.place.get(sel)?.host ?? '') ?? [])] : []), [o, sel]);

  const own = (id: Id) => fam.units.find((u) => u.cols.some((c) => c.cells.some((x) => x.id === id && !x.repeat)))?.key;
  const seen = (id: Id) => { const all = [...els.current.values()].flatMap((e) => [...e.querySelectorAll<HTMLElement>(`[data-p="${CSS.escape(id)}"]`)]); return all.find((e) => !e.dataset.again) ?? all[0]; };
  // Далеку рідню через шлюб дерево не малює: показуємо того, через кого вона рідня
  const find = (id: Id) => {
    let k = o.at.place.get(id)?.kin, e = seen(id);
    while (!e && k?.type === 'marriage') { k = k.of; e = seen(k.id); }
    return e ?? seen(o.at.place.get(id)?.host ?? o.root);
  };

  const keys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const me = e.target as HTMLElement;
    if (!me.matches('.main, .ghost') || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home'].includes(e.key)) return;
    e.preventDefault();
    const at = (x: Element) => { const r = x.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; };
    const a = at(me), all = [...e.currentTarget.querySelectorAll<HTMLElement>('.main, .ghost')].filter((x) => x !== me);
    const side = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, up = e.key === 'ArrowUp' ? -1 : 1;
    // Убік — сусід у тому самому ряду; вгору чи вниз — найближчий там, куди дивиться стрілка
    const row = me.closest<HTMLElement>('[data-row]')?.dataset.row;
    const to = e.key === 'Home' ? seen(o.root)
      : side ? all.filter((x) => x.closest<HTMLElement>('[data-row]')?.dataset.row === row && (at(x).x - a.x) * side > a.w / 2).sort((p, q) => Math.abs(at(p).x - a.x) + Math.abs(at(p).y - a.y) * 2 - Math.abs(at(q).x - a.x) - Math.abs(at(q).y - a.y) * 2)[0]
      : all.filter((x) => (at(x).y - a.y) * up > 20).sort((p, q) => Math.abs(at(p).y - a.y) * 1.5 + Math.abs(at(p).x - a.x) - Math.abs(at(q).y - a.y) * 1.5 - Math.abs(at(q).x - a.x))[0];
    if (!to) return;
    setFocus(to.closest<HTMLElement>('[data-key]')!.dataset.key!);
    to.focus();
  };
  const active = fam.units.some((u) => u.key === focus) ? focus : start;

  const fold = (f: Fold, text: string, tab: number, id: Id) => <button className="tg" aria-expanded={f.open} tabIndex={tab} aria-label={`${text}: ${named(face(o.ix, id).name)}`} onClick={() => { ui.hold(id); ui.flip(f.key, f.first); }}>{text}</button>;
  const cell = (c: Column, x: Cell, i: number, tab: number) => {
    if (x.ghost) { const g = x.ghost; return <button key={g.kind} className="ghost" tabIndex={tab === 0 || g.of === o.root ? 0 : -1} onClick={() => onAdd(g.kind, g.of)}>{ghost(g)}</button>; }
    const id = x.id!, person = c.cells[0]!.id!, mate = i > 0;
    const kids = mate ? c.kids.filter((k) => k.union && k.union === x.union) : c.kids.filter((k) => k.union && !c.cells.some((y) => y.union === k.union));
    const fin = findCount(o, id), sibs = !mate && !x.repeat ? c.sibs : undefined;
    return (
      <div key={`${id}${i}`} className={`cell${mate ? ' mate' : ''}${sel === id ? ' sel' : ''}${id === o.root ? ' root' : ''}`}>
        <CellBody id={id} sel={sel === id} tab={tab} repeat={x.repeat} label={id === o.tree.me ? t.you : mate ? unionTitle(o.ix, person, o.tree.unions[x.union!]!) : words(id)} onPick={onPick} />
        {(fin > 0 || sibs || kids.length > 0) && <div className="foot">
          {fin > 0 && <button className="fnd" tabIndex={tab} onClick={onFinds}>{t.finds.count(fin)}</button>}
          {sibs && fold(sibs, sibText(o.ix, id), tab, id)}
          {kids.map((k) => <span key={k.key}>{fold(k, t.family.kids(k.count), tab, id)}</span>)}
        </div>}
      </div>
    );
  };
  const unit = (u: Unit) => {
    const b = lay.boxes.get(u.key)!, tab = active === u.key ? 0 : -1;
    return (
      <li key={u.key} onFocus={() => setFocus(u.key)}>
        <div ref={(e) => { if (e) els.current.set(u.key, e); else els.current.delete(u.key); }} data-key={u.key} data-row={u.row} className={`card unit${u.cols.length > 1 ? ' two' : ''}`} style={{ left: b.x, top: b.y, width: b.w }}>
          {u.cols.map((c, i) => {
            const id = c.cells[0]!.id, br = branch(u.via[i] ?? null), all = c.kids.find((k) => !k.union);
            return (
              <div key={i} className={`col b${br}`}>
                {c.cells.map((x, n) => cell(c, x, n, tab))}
                {id && all && <div className="foot">{fold(all, t.family.kids(all.count), tab, id)}</div>}
              </div>
            );
          })}
        </div>
        {u.cols.map((c, i) => {
          const id = c.cells[0]!.id;
          // Згорнути предків можна з тієї картки, якої щойно торкнулися: зайвих стрілок на решті немає
          if (!id || c.up === undefined || (c.up && focus !== u.key)) return null;
          const known = mainParents(o.ix, id).length > 0;
          if (!known && !o.can.edit) return null;
          return (
            <button key={i} className={`more${c.up ? '' : known ? ' closed' : ' plus'}`} style={{ left: b.x + (i + 0.5) * M.cardW, top: b.y }} tabIndex={tab} aria-expanded={c.up}
              aria-label={`${c.up ? t.tree.less : known ? t.tree.parents : t.tree.addParents}: ${named(face(o.ix, id).name)}`} onClick={() => ui.toggle(id, !c.up)}>
              {c.up ? <Icon name="down" /> : known ? <>{t.tree.parents}<Icon name="up" /></> : '+'}
            </button>
          );
        })}
      </li>
    );
  };
  const rowName = (r: number) => (r === 0 ? (o.root === o.tree.me ? t.tree.mineGen : short(face(o.ix, o.root).name)) : r > 0 ? t.tree.gens[r] ?? t.tree.gen(r + 1) : t.tree.below[-r - 1] ?? t.tree.belowAll);
  const tone = (via: Id | null) => branch(via);

  return (
    <Board middle lay={lay} els={els} measured={measured} start={start} near={near} own={own} find={find} onKeys={keys}
      back={(pad) => lay.bands.map((b) => <div key={b.row} className={`band${b.row % 2 ? ' odd' : ''}${ui.zoom < 0.7 ? ' small' : ''}`} style={{ top: pad.y + b.y * ui.zoom, height: b.h * ui.zoom }}><span aria-hidden="true" style={{ marginTop: 6 * ui.zoom }}>{rowName(b.row)}</span></div>)}>
      <svg className="edges" width="1" height="1" aria-hidden="true">{[...lay.edges].sort((a, b) => Number(lit.has(a.id)) - Number(lit.has(b.id))).map((e) => <path key={e.key} d={e.d} className={`b${tone(e.via)}${e.soft ? ' soft' : ''}${lit.has(e.id) ? ' lit' : ''}`} />)}</svg>
      <ul aria-label={t.tree.label}>{lay.bands.map((b) => <li key={b.row}><ul aria-label={rowName(b.row)}>{fam.rows.get(b.row)!.map(unit)}</ul></li>)}</ul>
    </Board>
  );
}

/** Ім'я першим і найпомітнішим: прізвище в ряду братів і сестер те саме. Згори — ким доводиться. */
const CellBody = memo(function CellBody({ id, sel, tab, repeat, label, onPick }: { id: Id; sel: boolean; tab: number; repeat?: boolean; label: string; onPick: (id: Id, host: Id) => void }) {
  const { o } = useCtx(), f = face(o.ix, id), years = lifeYears(f), name = given(f.name);
  return (
    <button className="main" data-p={id} data-again={repeat ? '' : undefined} tabIndex={tab} aria-pressed={sel} onClick={() => onPick(id, id)}>
      {label && <span className="kin">{label}</span>}
      {name && <span className="gn">{name}</span>}
      <span className="sn">{f.name.surname ?? (name ? <i>{t.noSurname}</i> : <i>{t.noName}</i>)}{bornAs(f) && <i> ({bornAs(f)})</i>}</span>
      {(years || f.status !== 'family') && !hollow(o.ix, id) && <span className="when">{years} <Mark status={f.status} /></span>}
      {repeat && <span className="where">{t.tree.repeat}</span>}
    </button>
  );
});
