import { useEffect, useMemo, useRef, useState } from 'react';
import { addMaterial, removeMaterial } from '../core/changes';
import { parseDate, year } from '../core/dates';
import { newId } from '../core/ids';
import { norm, site, sources } from '../core/text';
import { allNames, face, search } from '../core/tree';
import type { Id, MaterialType } from '../core/types';
import { store } from '../data/store';
import { act, dateText, t } from '../i18n';
import { aboutWhom, byDate, dated, isChecked, Dialog, Icon, Linked, named, matType, saveAs, Tile, useAct, useCtx } from './kit';
import { isPdf, openPdf, pageImage, PDF } from './pdf';
import { DateField } from './PersonForm';
import { closeLayer, openLayer, openPerson } from './route';
import { Scan } from './Scan';

const TYPES = Object.keys(t.mats.types) as MaterialType[];

export function Materials() {
  const { o } = useCtx();
  const [type, setType] = useState<MaterialType | ''>('');
  const [q, setQ] = useState('');
  const all = useMemo(() => Object.values(o.tree.materials).sort(byDate), [o]);
  const words = norm(q).split(' ').filter(Boolean);
  const list = all.filter((m) => (!type || m.type === type) && words.every((w) => `${norm(`${m.title} ${m.date?.text ?? ''} ${dateText(m.date)} ${m.year ?? ''} ${m.text ?? ''}`)} ${m.people.map((p) => allNames(o.ix, p)).join(' ')}`.includes(w)));
  if (!all.length) return <div className="in empty"><h2>{t.mats.empty}</h2>{o.can.edit && <button className="btn pri" onClick={() => openLayer({ d: 'file' })}>{t.mats.add}</button>}</div>;
  return (
    <div className="in"><h2 className="vh">{t.mats.title}</h2>
      <div className="bar"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={t.mats.search} placeholder={t.mats.search} />{o.can.edit && <button className="btn" onClick={() => openLayer({ d: 'file' })}>{t.mats.add}</button>}</div>
      <div className="chips" role="group" aria-label={t.mats.type}>{(['', ...TYPES] as const).filter((k) => !k || all.some((m) => m.type === k)).map((k) => <button key={k} className="btn" aria-pressed={type === k} onClick={() => setType(k)}>{k ? t.mats.types[k] : t.mats.all}</button>)}</div>
      {list.length ? <div className="tiles">{list.map((m) => <Tile key={m.id} m={m} onOpen={() => openLayer({ m: m.id })} />)}</div> : <p className="mu">{t.mats.none}</p>}
    </div>
  );
}

export function Viewer({ id }: { id: Id }) {
  const { o } = useCtx();
  const { commit } = useAct();
  const m = o.tree.materials[id], [err, setErr] = useState('');
  useEffect(() => { if (!m) closeLayer(); }, [m]);
  if (!m) return null;
  const proves = Object.values(o.tree.citations).filter((c) => c.material === id).flatMap((c) => { const x = o.tree.claims[c.claim]; return x ? [{ c, x }] : []; });
  const about = aboutWhom(o, m);
  const region = Object.values(o.tree.proposals).find((p) => p.material === id)?.items.find((i) => i.state === 'pending')?.region;
  const { text, urls } = sources(m.text), file = m.file?.kind === 'stored' ? m.file : undefined;
  const save = async () => {
    setErr('');
    try { const b = await store.repo.getFile(file!.doc ?? file!.key, o.slot); if (b) saveAs(b, `${m.title}.${file!.doc ? 'pdf' : b.type.split('/')[1]!.replace('jpeg', 'jpg')}`); else setErr(t.mats.gone); } catch { setErr(t.mats.failed); }
  };
  return (
    <Dialog label={m.title} onClose={closeLayer} className={m.file ? 'look' : 'rec'}>
      {m.file && <Scan key={id} m={m} region={region} />}
      <div className="inf">
        <header><h2>{m.title}</h2><button className="ic" aria-label={t.form.close} onClick={closeLayer}>×</button></header>
        <p className="mu">{matType(m)} · {isChecked(o, m) ? t.mats.checked : t.mats.unchecked}</p>
        {!m.file && <p>{t.mats.noScanHere}</p>}
        {urls.map((u) => { const s = site(u), why = s === 'FamilySearch' ? t.mats.signIn : s.endsWith('народа»') ? t.mats.vpn : ''; return <div key={u} className="src1"><a className="btn" href={u} target="_blank" rel="noopener noreferrer">{(m.file ? t.mats.wholeAt : t.mats.openAt)(s)}<Icon name="out" /></a>{why && <small>{why}</small>}</div>; })}
        {text && <><h3>{t.mats.says}</h3><p className="para"><Linked text={text} /></p></>}
        {about.length > 0 && <h3>{t.mats.about}</h3>}
        <ul className="rel">{about.map((p) => <li key={p}><button onClick={() => openPerson(p)}><span className="nm">{named(face(o.ix, p).name)}</span></button></li>)}</ul>
        {proves.length > 0 && <><h3>{t.mats.proves}</h3><ul className="plain">{proves.map(({ c, x }) => <li key={c.id}>{t.facts[x.kind]}: {[dated(x), x.place, x.name && named(x.name)].filter(Boolean).join(', ')}{c.quote && <><br /><q>{c.quote}</q></>}</li>)}</ul></>}
        {file && <div className="acts"><button className="btn" onClick={() => void save()}>{file.doc ? t.mats.savePdf : t.mats.saveScan}</button>{o.can.edit && <button className="btn bad" onClick={() => { commit(removeMaterial(o.tree, id, act('materialGone'))); closeLayer(); }}><Icon name="bin" />{t.mats.remove}</button>}</div>}
        {err && <p className="warn" role="alert">{err}</p>}
      </div>
    </Dialog>
  );
}

/** Зменшує фото до розумного розміру: досить, щоб прочитати рукопис, і не забиває сховище. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, 3600 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('blob'))), 'image/jpeg', 0.9));
}

export function FileForm({ person }: { person?: Id }) {
  const { o } = useCtx();
  const { commit } = useAct();
  /** Знімок або перша сторінка; doc — сам PDF, який лишається таким, як його додали. */
  const [blob, setBlob] = useState<Blob | null>(null);
  const [doc, setDoc] = useState<{ b: Blob; pages: number } | null>(null), [busy, setBusy] = useState(false);
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  const [v, setV] = useState({ type: 'photo' as MaterialType, title: '', year: '', text: '' });
  const [people, setPeople] = useState<Id[]>(person ? [person] : []);
  const [q, setQ] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const pick = async (f?: File) => {
    if (!f) return;
    setErr('');
    if (f.size > 30e6) return setErr(t.mats.big);
    setBusy(true);
    try {
      let b: Blob, d: typeof doc = null;
      if (isPdf(f)) {
        const pdf = await openPdf(f);
        try { b = await pageImage(pdf, 1); d = { b: new Blob([f], { type: 'application/pdf' }), pages: pdf.numPages }; } finally { void pdf.loadingTask.destroy(); }
        // PDF — майже завжди папір, а не фото
        setV((x) => (x.type === 'photo' ? { ...x, type: 'other' } : x));
      } else b = await shrink(f);
      setBlob(b); setDoc(d); setUrl(URL.createObjectURL(b));
    } catch (e) { setErr((e as Error)?.name === 'PasswordException' ? t.mats.locked : PDF ? t.mats.bad : t.mats.badPhoto); }
    setBusy(false);
  };
  const save = async () => {
    if (!blob) return input.current?.click();
    const key = newId(), pdf = doc && newId();
    setBusy(true);
    try { await store.repo.putFile(key, blob, o.slot); if (pdf) await store.repo.putFile(pdf, doc.b, o.slot); } catch { setBusy(false); return setErr(t.bar.failed); }
    const d = parseDate(v.year), y = year(d ?? undefined);
    commit(addMaterial(o.tree, { type: v.type, title: v.title.trim() || t.mats.types[v.type], ...(y ? { year: y } : {}), ...(d && d.text !== String(y) ? { date: d } : {}), ...(v.text.trim() ? { text: v.text.trim() } : {}), checked: true, people, file: { kind: 'stored', key, ...(pdf ? { doc: pdf, pages: doc.pages } : {}) } }, act('material')), person);
    closeLayer();
  };
  const hits = q.trim() ? search(o.ix, q, 5).filter((x) => !people.includes(x)) : [];
  return (
    <Dialog label={t.mats.formTitle} onClose={closeLayer}>
      <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <header><h2>{t.mats.formTitle}</h2><button type="button" className="ic" aria-label={t.form.close} onClick={closeLayer}>×</button></header>
        <div className="fb">
          <div className="wide">
            {url && <img className="prev" src={url} alt="" />}
            {doc && <p className="mu">PDF, {t.mats.pages(doc.pages)}</p>}
            <label className="btn file" aria-disabled={busy}>{busy ? t.mats.loading : PDF ? t.mats.pick : t.mats.add}<input ref={input} type="file" disabled={busy} accept={PDF ? 'image/*,application/pdf,.pdf' : 'image/*'} onChange={(e) => void pick(e.target.files?.[0])} /></label>
          </div>
          <label className="f">{t.mats.type}<select value={v.type} onChange={(e) => setV({ ...v, type: e.target.value as MaterialType })}>{TYPES.map((k) => <option key={k} value={k}>{t.mats.types[k]}</option>)}</select></label>
          <DateField label={t.mats.year} value={v.year} onChange={(year) => setV({ ...v, year })} />
          <label className="f wide">{t.mats.name}<input type="text" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></label>
          <label className="f wide">{t.mats.text}<textarea rows={3} value={v.text} onChange={(e) => setV({ ...v, text: e.target.value })} /></label>
          <div className="wide"><p className="lb">{t.mats.who}</p>
            <div className="chips wrap">{people.map((p) => <button type="button" key={p} className="btn" aria-label={`${t.panel.remove}: ${named(face(o.ix, p).name)}`} onClick={() => setPeople(people.filter((x) => x !== p))}>{named(face(o.ix, p).name)} ×</button>)}</div>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={t.mats.whoAdd} placeholder={t.mats.whoAdd} />
            {hits.length > 0 && <ul className="rel">{hits.map((x) => <li key={x}><button type="button" onClick={() => { setPeople([...people, x]); setQ(''); }}><span className="nm">{named(face(o.ix, x).name)}</span></button></li>)}</ul>}
          </div>
        </div>
        <footer><div className="msgs" role="status">{err && <p className="warn">{err}</p>}</div><div className="acts end"><button className="btn pri" disabled={!blob || busy}>{t.form.save}</button></div></footer>
      </form>
    </Dialog>
  );
}
