import { memo } from 'react';
import { famKey, sibsKey, unionKeyOf } from '../core/kinship';
import { byBirth, childrenOfUnion, bornAs, face, partnerIn, siblings, unions, type Index } from '../core/tree';
import type { Id, Union } from '../core/types';
import { capital, t } from '../i18n';
import { FullName, given, hollow, lifeYears, Mark, named, unionTitle, useCtx, useFace, useKin } from './kit';

/** Рядок родича всередині картки: вибрати або розгорнути його власну родину. */
function Row({ id, host, sel, tab, onPick, half, deep = true, surname = false, depth = 0 }: {
  id: Id; host: Id; sel?: Id; tab: number; onPick: (id: Id, host: Id) => void; half?: 'father' | 'mother' | 'parent'; deep?: boolean; surname?: boolean; depth?: number;
}) {
  const { o, ui } = useCtx();
  const f = useFace(id);
  const fams = deep ? unions(o.ix, id).filter((u) => partnerIn(u, id) || childrenOfUnion(o.ix, u.id).length) : [];
  const kids = fams.reduce((s, u) => s + childrenOfUnion(o.ix, u.id).length, 0);
  const open = ui.has(famKey(id));
  return (
    <li>
      <div className="row">
        <button className={`p${sel === id ? ' sel' : ''}`} data-p={id} tabIndex={tab} aria-pressed={sel === id} onClick={() => onPick(id, host)}>
          <span className="nm">{surname || !given(f.name) ? <FullName f={f} /> : given(f.name)}{half && <em>, {t.family.half(half, f.person.sex)}</em>}</span>
          <small>{lifeYears(f)} <Mark status={f.status} /></small>
        </button>
        {fams.length > 0 && depth < 6 && (
          <button className="tg" aria-expanded={open} tabIndex={tab} aria-label={`${kids ? t.family.kids(kids) : t.family.marriage}: ${named(f.name)}`} onClick={() => { ui.hold(host); ui.flip(famKey(id)); }}>
            {kids ? t.family.kids(kids) : t.family.marriage}
          </button>
        )}
      </div>
      {open && fams.map((u) => {
        const mate = partnerIn(u, id), ch = byBirth(o.ix, childrenOfUnion(o.ix, u.id));
        return (
          <div className="grp" key={u.id}>
            {mate && <><p className="cap">{unionTitle(o.ix, id, u)}</p><ul><Row id={mate} host={host} sel={sel} tab={tab} onPick={onPick} deep={false} surname /></ul></>}
            {ch.length > 0 && <><p className="cap">{t.family.kidsOne}</p><ul>{ch.map((c) => <Row key={c} id={c} host={host} sel={sel} tab={tab} onPick={onPick} depth={depth + 1} />)}</ul></>}
          </div>
        );
      })}
    </li>
  );
}

export function sibText(ix: Index, id: Id): string {
  const s = siblings(ix, id), sex = (x: Id) => ix.tree.persons[x]!.sex;
  const m = s.filter((x) => sex(x.id) === 'm').length, f = s.filter((x) => sex(x.id) === 'f').length;
  if (m + f < s.length) return t.family.sibs(s.length);
  return [f && t.family.sisters(f), m && t.family.brothers(m)].filter(Boolean).join(', ');
}

/** Шлюби людини, яких не видно на самій схемі: усі, крім того, від якого йде лінія до «Ви». */
export function sideUnions(ix: Index, id: Id, line: Set<Id>): Union[] {
  return unions(ix, id).filter((u) => (partnerIn(u, id) || childrenOfUnion(ix, u.id).length) && !childrenOfUnion(ix, u.id).some((c) => line.has(c)));
}

function UnionGroup({ u, id, sel, tab, onPick }: { u: Union; id: Id; sel?: Id; tab: number; onPick: (id: Id, host: Id) => void }) {
  const { o, ui } = useCtx();
  const mate = partnerIn(u, id), kids = byBirth(o.ix, childrenOfUnion(o.ix, u.id));
  const k = unionKeyOf(u.id), open = ui.has(k), more = unions(o.ix, id).some((x) => x.id !== u.id && childrenOfUnion(o.ix, x.id).length);
  return (
    <div className="grp">
      <p className="cap">{mate ? unionTitle(o.ix, id, u) : capital(t.family.unknownMate[o.tree.persons[id]!.sex])}</p>
      {mate && <ul><Row id={mate} host={id} sel={sel} tab={tab} onPick={onPick} deep={unions(o.ix, mate).length > 1} surname /></ul>}
      {kids.length > 0 && (
        <>
          <button className="tg" aria-expanded={open} tabIndex={tab} onClick={() => { ui.hold(id); ui.flip(k); }}>{!mate && more ? t.family.moreKids(t.family.kids(kids.length)) : t.family.kids(kids.length)}</button>
          {open && <div className="grp"><ul>{kids.map((c) => <Row key={c} id={c} host={id} sel={sel} tab={tab} onPick={onPick} />)}</ul></div>}
        </>
      )}
    </div>
  );
}

export const CardBody = memo(function CardBody({ id, sel, active, kin, repeat, finds, onPick, onFinds }: {
  id: Id; sel?: Id; active: boolean; kin?: boolean; repeat?: boolean; finds: number; onPick: (id: Id, host: Id) => void; onFinds: () => void;
}) {
  const { o, ui } = useCtx();
  const words = useKin();
  const f = face(o.ix, id), years = lifeYears(f), tab = active ? 0 : -1;
  const sibs = siblings(o.ix, id), open = ui.has(sibsKey(id));
  const line = new Set(o.at.path.keys());
  return (
    <>
      <button className="main" data-p={id} tabIndex={tab} aria-pressed={sel === id} onClick={() => onPick(id, id)}>
        {(kin || id === o.tree.me || id === o.root) && <span className="kin">{id === o.tree.me ? t.you : words(id)}</span>}
        <span className="sn">{f.name.surname ?? (given(f.name) ? <i>{t.noSurname}</i> : <i>{t.noName}</i>)}{bornAs(f) && <i> ({bornAs(f)})</i>}</span>
        {(given(f.name) || f.name.surname) && <span className="gn">{given(f.name) || <i>{t.noGiven}</i>}</span>}
        {(years || f.status !== 'family') && !hollow(o.ix, id) && <span className="when">{years} <Mark status={f.status} /></span>}
        {repeat && <span className="where">{t.tree.repeat}</span>}
      </button>
      {(finds > 0 || (!repeat && sibs.length > 0)) && <div className="foot">
        {finds > 0 && <button className="fnd" tabIndex={tab} onClick={onFinds}>{t.finds.count(finds)}</button>}
        {!repeat && sibs.length > 0 && <button className="tg" aria-expanded={open} tabIndex={tab} onClick={() => { ui.hold(id); ui.flip(sibsKey(id)); }}>{sibText(o.ix, id)}</button>}
      </div>}
      {!repeat && open && sibs.length > 0 && <div className="grp"><ul>{sibs.map((s) => <Row key={s.id} id={s.id} host={id} sel={sel} tab={tab} onPick={onPick} half={s.half} />)}</ul></div>}
      {!repeat && sideUnions(o.ix, id, line).map((u) => <UnionGroup key={u.id} u={u} id={id} sel={sel} tab={tab} onPick={onPick} />)}
    </>
  );
});
