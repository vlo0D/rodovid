import { useEffect, useRef, useState, type ReactNode } from 'react';
import { preferClaim, removalImpact, setStatus } from '../core/changes';
import { parseDate } from '../core/dates';
import { byBirth, childrenOfUnion, claimsOf, face, mainClaim, mainParents, otherParents, partnerIn, siblings, unions } from '../core/tree';
import type { Claim, Id, Status } from '../core/types';
import { act, dateText, t } from '../i18n';
import { useAdded } from './added';
import { findCount } from './Scheme';
import { home } from './Tools';
import { byDate, dated, FullName, hollow, Icon, isChecked, lifeYears, Linked, Mark, named, Picture, Proof, sourceOf, refocus, short, Tile, unionTitle, useAct, useCtx, useFace, useKin, when } from './kit';
import { wanted } from './PersonForm';
import { back, canStepBack, closePanel, go, openLayer, openPerson, route } from './route';

type Tab = 'about' | 'family' | 'materials';

function Rel({ id, note, onGo }: { id: Id; note?: string; onGo: (id: Id) => void }) {
  const f = useFace(id);
  return (
    <li><button data-p={id} onClick={() => onGo(id)}>
      <span className="nm"><FullName f={f} />{note && <em>, {note}</em>}</span><span className="dt">{lifeYears(f)} <Mark status={f.status} /></span>
    </button></li>
  );
}

/** Факт із походженням (INV-3) і рештою версій. Розповідь видно з її джерела, документ — із галочки й посилання. `told` — джерело вже названо для всієї людини. */
function Fact({ label, claims, told }: { label: string; claims: Claim[]; told?: boolean }) {
  const { o } = useCtx();
  const { commit } = useAct();
  if (!claims.length) return null;
  const line = (c: Claim) => [dated(c), c.place, c.text].filter(Boolean).join(', ') || t.noDates;
  const origin = (c: Claim) => {
    const docs = o.ix.citations.get(c.id) ?? [], from = sourceOf(c);
    const proof = c.status === 'family' ? !from && !docs.length && !told && <span>{t.status.family}</span> : c.status === 'confirmed' && (from || docs.length) ? <Mark status="confirmed" /> : <Proof status={c.status} />;
    if (!proof && !from && !docs.length) return null;
    return <span className="src">{proof}<span>{from && <span><Linked text={from} /></span>}
      {docs.map((x) => <button key={x.id} className="lnk" onClick={() => openLayer({ m: x.material })}>{o.tree.materials[x.material]?.title}</button>)}
    </span></span>;
  };
  const [main, ...rest] = claims as [Claim, ...Claim[]];
  return (
    <>
      <dt>{label}</dt>
      <dd>{line(main)}{origin(main)}
        {rest.map((c) => (
          <div className="ver" key={c.id}><span>{t.panel.versions}: {line(c)}</span>{origin(c)}
            {o.can.edit && <button className="lnk" onClick={() => commit(preferClaim(o.tree, c.id, act('main')), c.subject)}>{t.panel.makeMain}</button>}</div>
        ))}
      </dd>
    </>
  );
}

export function addOptions(o: ReturnType<typeof useCtx>['o'], id: Id): { key: string; label: string }[] {
  const ps = mainParents(o.ix, id), sex = (p: Id) => o.tree.persons[p]!.sex;
  const us = unions(o.ix, id), mates = us.filter((u) => partnerIn(u, id));
  const out: { key: string; label: string }[] = [];
  if (ps.length < 2) {
    const has = ps[0] ? sex(ps[0].parent!) : null;
    if (has !== 'm') out.push({ key: 'father', label: t.add.father });
    if (has !== 'f') out.push({ key: 'mother', label: t.add.mother });
  }
  out.push({ key: 'sibling', label: t.add.sibling });
  out.push({ key: 'spouse', label: mates.length ? t.add.spouseMore : t.add.spouse });
  if (us.length < 2) out.push({ key: us[0] ? `child.${us[0].id}` : 'child', label: t.add.child });
  else for (const u of us) { const m = partnerIn(u, id); out.push({ key: `child.${u.id}`, label: m ? t.add.childOf[sex(m)](short(face(o.ix, m).name)) : t.add.childAlone(t.family.unknownMate[sex(id)]) }); }
  return out;
}

export function Panel({ id }: { id: Id }) {
  const { o, ui } = useCtx();
  const { commit } = useAct();
  const words = useKin();
  const [tab, setTab] = useState<Tab>('about');
  const [adding, setAdding] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const f = face(o.ix, id), ix = o.ix;
  useEffect(() => { setAdding(false); if (body.current) body.current.scrollTop = 0; }, [id]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]') && !(e.target as HTMLElement).closest('.search')) closePanel(); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, []);

  // Панель закрито: вибір клавіатури повертається на картку людини
  const last = useRef(id);
  last.current = id;
  useEffect(() => () => refocus(last.current), []);
  const goTo = (x: Id) => { openPerson(x); if (route().view === 'tree') ui.reveal(o, x); };
  const mats = [...(ix.materialsOf.get(id) ?? [])].sort(byDate);
  // Картинку показуємо тут, а не в дереві: картки там не ростуть і нічого не зсувається. Спершу фото, потім звірений скан
  const seen = mats.filter((m) => m.file && isChecked(o, m)), shot = mats.find((m) => m.file && m.type === 'photo') ?? seen[0];
  const parents = mainParents(ix, id), others = otherParents(ix, id), sibs = siblings(ix, id), us = unions(ix, id);
  const kinN = parents.length + others.length + sibs.length + us.reduce((s, u) => s + (partnerIn(u, id) ? 1 : 0) + childrenOfUnion(ix, u.id).length, 0);
  const finds = findCount(o, id);
  const also = claimsOf(ix, id, 'variant'), name = mainClaim(ix, id, 'name');
  const facts = (['birth', 'death', 'service'] as const).map((k) => [k, claimsOf(ix, id, k)] as const);
  const notes = claimsOf(ix, id, 'note'), empty = hollow(ix, id);
  const mark = (s: Status) => commit(setStatus(o.tree, id, s, act('status', s, named(f.name))), id);
  const sourced = facts.some(([, c]) => c.some((x) => sourceOf(x) || ix.citations.get(x.id)?.length));
  const told = !!name && !!sourceOf(name) && !sourced, added = useAdded(id);
  // Далеких і бічних родичів показуємо зі шляхом від «Ви»; для близьких досить слова «дід»
  const place = o.kin.place.get(id), line = place ? o.kin.path.get(place.host) ?? [] : [];
  const crumbs = place && (line.length > 3 || (place.host !== id && line.length > 1)) ? (place.host === id ? line.slice(0, -1) : line) : [];
  // Чого бракує про людину: від цього починається розмова з рідними
  const gaps = !o.can.edit || f.status === 'rejected' || empty ? [] : ([!f.birth?.date && 'birth', !f.birth?.place && 'birthPlace', f.person.living === false && !f.death?.date && 'death', !mats.length && 'doc'] as const).filter((x) => x !== false);
  const list = (title: string, ids: { id: Id; note?: string }[]) => ids.length > 0 && <><h3>{title}</h3><ul className="rel">{ids.map((x) => <Rel key={x.id} {...x} onGo={goTo} />)}</ul></>;

  const tabs: [Tab, string, number][] = [['about', t.panel.about, 0], ['family', t.panel.family, kinN], ['materials', t.panel.materials, mats.length]];
  const content: Record<Tab, ReactNode> = {
    about: (
      <>
        {finds > 0 && <button className="note find" onClick={() => go({ slot: o.slot, view: 'finds' })}><b>{t.panel.find}</b><span>{t.panel.look}</span></button>}
        {f.status === 'candidate' && o.can.edit ? <div className="note"><p><b>{t.panel.confirmPerson}</b></p><p className="mu">{t.statusWhy.candidate}.</p><div className="acts"><button className="btn" onClick={() => mark('confirmed')}>{t.panel.yes}</button><button className="btn" onClick={() => mark('rejected')}>{t.panel.no}</button></div></div>
          : f.status !== 'family' && f.status !== 'confirmed' && !empty && <p className="mu why">{t.statusWhy[f.status]}.{f.status === 'rejected' && o.can.edit && <> <button className="lnk" onClick={() => mark('candidate')}>{t.panel.rethink}</button></>}</p>}
        {shot && <button className={`shot${shot.type === 'photo' ? '' : ' doc'}`} onClick={() => openLayer({ m: shot.id })}><span className="vh">{t.mats.types[shot.type]}: {shot.title}</span><span aria-hidden="true"><Picture m={shot} /></span></button>}
        <dl>
          {facts.map(([k, c]) => <Fact key={k} label={t.facts[k]} claims={c} told={told || !!added} />)}
          {us.map((u) => <Fact key={u.id} label={t.facts.marriage} claims={claimsOf(ix, u.id, 'marriage')} told={told || !!added} />)}
          {also.length > 0 && <Fact label={t.panel.also} claims={also.map((c) => ({ ...c, text: named(c.name ?? {}) }))} told={told || !!added} />}
        </dl>
        {notes.map((c) => <p key={c.id} className="para"><Linked text={c.text ?? ''} /></p>)}
        {told && <p className="mu">{sourceOf(name)}</p>}
        {gaps.length > 0 && <div className="chips wrap">{gaps.map((g) => <button key={g} className="gap" onClick={() => { if (g === 'doc') openLayer({ d: `file.${id}` }); else { wanted.current = g; openLayer({ d: `edit.${id}` }); } }}>+ {t.panel.gap[g]}</button>)}</div>}
        {added && <p className="mu by">{t.panel.added(added.name, dateText(parseDate(new Date(added.at).toLocaleDateString('sv-SE'))!))}</p>}
      </>
    ),
    family: (
      <>
        {kinN === 0 && <p className="mu">{t.family.empty}</p>}
        {list(t.family.parents, parents.map((l) => ({ id: l.parent! })))}
        {list(t.family.other, others.map((l) => ({ id: l.parent! })))}
        {us.map((u) => {
          const mate = partnerIn(u, id), kids = byBirth(ix, childrenOfUnion(ix, u.id)), m = mainClaim(ix, u.id, 'marriage');
          if (!mate && !kids.length) return null;
          return <section key={u.id}>{mate && list(`${unionTitle(ix, id, u)}${when(m) ? `, ${when(m)}` : ''}`, [{ id: mate }])}{list(!mate && us.length > 1 ? `${t.family.kidsOne}, ${t.family.unknownMate[f.person.sex]}` : t.family.kidsOne, kids.map((x) => ({ id: x })))}</section>;
        })}
        {list(t.family.siblings, sibs.map((s) => ({ id: s.id, note: s.half && t.family.half(s.half, o.tree.persons[s.id]!.sex) })))}
      </>
    ),
    materials: (
      <>
        {mats.length ? <div className="tiles two">{mats.map((m) => <Tile key={m.id} m={m} onOpen={() => openLayer({ m: m.id })} />)}</div> : !o.can.edit && <p className="mu">{t.mats.empty}</p>}
        {o.can.edit && <div className="acts"><button className="btn" onClick={() => openLayer({ d: `file.${id}` })}>{t.panel.addMat}</button></div>}
      </>
    ),
  };

  return (
    <aside className="panel" aria-label={`${t.panel.label}: ${named(f.name)}`} ref={ref}>
      <div className="ph">
        <div className="top">
          {canStepBack() && <button className="ic" aria-label={t.panel.back} title={t.panel.back} onClick={back}>‹</button>}
          <div className="who"><h2><FullName f={f} /></h2><p className="k">{f.status !== 'rejected' && <span>{words(id)}</span>}{!empty && f.status !== 'family' && <Proof status={f.status} />}</p>
            {crumbs.length > 0 && <nav className="way" aria-label={t.tree.path}>{crumbs.map((x, i) => <button key={x} onClick={() => goTo(x)}>{i ? short(face(ix, x).name) : t.you}</button>)}</nav>}
            {route().view === 'tree' && (id === o.root || id === o.tree.me
              ? o.root !== o.tree.me && <button className="lnk" onClick={home}>‹ {t.tree.mine}</button>
              : <button className="lnk" onClick={() => go({ slot: o.slot, view: 'tree', c: id, p: id })}>{t.panel.from}</button>)}
            {route().view !== 'tree' && <button className="lnk" onClick={() => { openPerson(id, 'tree'); ui.reveal(o, id); }}>{t.tree.showHere}</button>}</div>
          <button className="ic" aria-label={t.panel.close} title={t.panel.close} onClick={closePanel}>×</button>
        </div>
        <div className="tabs" role="tablist" onKeyDown={(e) => { const i = tabs.findIndex((x) => x[0] === tab), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const n = tabs[(i + d + 3) % 3]![0]; setTab(n); ref.current?.querySelector<HTMLElement>(`#tab-${n}`)?.focus(); } }}>
          {tabs.map(([k, label, n]) => <button key={k} id={`tab-${k}`} role="tab" aria-selected={tab === k} aria-controls="tabpanel" tabIndex={tab === k ? 0 : -1} onClick={() => setTab(k)}>{label}{n > 0 && <small>{n}</small>}</button>)}
        </div>
      </div>
      <div className="pb" id="tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`} ref={body} tabIndex={-1}>{content[tab]}</div>
      {o.can.edit && <div className="pf">
        {adding && <div className="adds" role="group" aria-label={t.panel.addWho}>{addOptions(o, id).map((a) => { const [kind, u] = a.key.split('.'); return <button key={a.key} className="btn" onClick={() => { setAdding(false); openLayer({ d: ['add', kind, id, u].filter(Boolean).join('.') }); }}>{a.label}</button>; })}</div>}
        <div className="do">
          <button className={`btn new${adding ? '' : ' pri'}`} aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? t.panel.close : t.panel.add}</button>
          <button className="ic" aria-label={t.panel.edit} title={t.panel.edit} onClick={() => openLayer({ d: `edit.${id}` })}><Icon name="edit" /></button>
          {id !== o.tree.me && !(empty && removalImpact(o.tree, id).keeps) && <button className="ic del" aria-label={t.panel.remove} title={t.panel.remove} onClick={() => openLayer({ d: `remove.${id}` })}><Icon name="bin" /></button>}
        </div>
      </div>}
    </aside>
  );
}
