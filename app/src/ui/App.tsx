import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { removalImpact, removePerson, startTree } from '../core/changes';
import { parseDate } from '../core/dates';
import { kinship, readers } from '../core/kinship';
import { nameCase, norm } from '../core/text';
import { face, pendingItems, search } from '../core/tree';
import type { Id, Sex, Tree } from '../core/types';
import { readFile, writeFile } from '../data/file';
import { isLocal, MemoryRepository, openRepository, SplitRepository, type Slot } from '../data/repository';
import { sampleTree } from '../data/sample';
import { BadTree } from '../data/schema';
import { cloud, deleteTree, hasCloud, removeMember } from '../data/cloud';
import { lockOf, open as unlock } from '../data/share';
import { store, useStore, type Open } from '../data/store';
import { act, actText, lang, LANGS, look, setLang, setLook, stock, t, usePrefs, type Lang, type Look } from '../i18n';
import { Enter, MoveButton, publish, Shelves, useUser } from './Account';
import { Finds } from './Finds';
import { FileForm, Materials, Viewer } from './Materials';
import { Panel } from './Panel';
import { Choice, DateField, drafts, justAdded, PersonForm } from './PersonForm';
import { Dialog, FullName, given, Icon, lifeYears, named, refocus, Shared, short, useAct, useCtx, useFace, useKin, useWide, saveAs, useNameCase } from './kit';
import { useNewer } from './newer';
import { closeLayer, closePanel, go, openLayer, openPerson, swap, useRoute, type ViewName } from './route';
import { Family } from './Family';
import { Scheme } from './Scheme';
import { Join, ShareDialog } from './Share';
import { Steps } from './Steps';
import { Tools } from './Tools';
import { useTreeUi } from './tree-ui';

/** Сторінка для родини: дерево запечатане в ній самій. */
const LOCK = lockOf();
const make = () => sampleTree(lang);
/** Приклад, якого ще не чіпали, показуємо мовою інтерфейсу. */
async function freshSample() {
  const o = store.state.open;
  if (o?.slot === 'example' && !o.undo.length && !o.redo.length && o.tree.title !== make().title) await store.replace('example', make());
}
const openSlot = async (slot: Slot) => { if (await store.open(slot, slot === 'example' ? make : undefined)) go({ slot, view: 'tree' }); else go({ view: 'tree' }); };

export function App() {
  const s = useStore(), r = useRoute(), prefs = usePrefs(), who = useUser();
  /** Спільне дерево відкриваємо лише після входу. */
  const shared = !!r.slot && !isLocal(r.slot), wait = shared && !who;
  useEffect(() => { void (async () => store.init(hasCloud && !LOCK ? new SplitRepository(await openRepository(), cloud) : undefined, LOCK ? `rodovid-${LOCK.id}` : undefined))(); }, []);
  useEffect(() => { void freshSample(); }, [prefs, s.open?.slot]);
  // Адреса веде: відкриваємо те дерево, яке в ній назване
  useEffect(() => {
    if (!s.ready) return;
    if (shared && !hasCloud) return go({ view: 'tree' });
    if (wait) { if (s.open) store.close(); return; }
    if (r.slot && s.open?.slot !== r.slot) void openSlotQuiet(r.slot); else if (!r.slot && s.open) store.close();
  }, [s.ready, r.slot, s.open, wait]);
  // Рідні правлять те саме дерево: питаємо про нове, доки сторінку видно
  const live = !!s.open && !isLocal(s.open.slot);
  useEffect(() => {
    if (!live) return;
    const ask = () => { if (document.visibilityState === 'visible') void store.check(); }, h = setInterval(ask, 5000);
    ask(); // хто просить доступ, видно одразу
    document.addEventListener('visibilitychange', ask); addEventListener('online', ask);
    return () => { clearInterval(h); document.removeEventListener('visibilitychange', ask); removeEventListener('online', ask); };
  }, [live]);
  useEffect(() => { if (live && s.unreadable === 'closed') go({ view: 'tree' }); }, [live, s.unreadable]);
  // На сторінці для родини початку немає: одразу дерево, а першого разу — вхід
  const inside = !!LOCK && s.ready && !r.slot && !!s.own && !s.unreadable;
  useEffect(() => { if (inside) swap({ slot: 'own', view: 'tree' }); }, [inside]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (store.state.failed && store.dirty) e.preventDefault(); };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, []);
  if (r.join && hasCloud) return <main className="start"><Langs /><Join key={lang} token={r.join} /></main>;
  if (hasCloud && s.ready && wait) return who === null ? <main className="start"><Langs /><div><p className="brand">{t.app}</p><h1>{t.start.title}</h1><Enter key={lang} /></div></main> : <p className="wait">{t.loading}</p>;
  if (!s.ready || inside || (r.slot && s.open?.slot !== r.slot)) return <p className="wait">{t.loading}</p>;
  return r.slot && s.open ? <Workspace key={`${s.open.slot}/${s.open.tree.id}/${s.open.tree.me}/${lang}`} /> : LOCK ? <Gate key={lang} /> : <Start key={lang} />;
}
async function openSlotQuiet(slot: Slot) { if (!(await store.open(slot, slot === 'example' ? make : undefined))) go({ view: 'tree' }); }

// ---------- початок ----------
const Langs = () => <div className="langs" role="group" aria-label={t.menu.lang}>{(Object.keys(LANGS) as Lang[]).map((l) => <button key={l} lang={l} aria-pressed={l === lang} onClick={() => setLang(l)}>{LANGS[l]}</button>)}</div>;
/** Вхід на сторінку для родини. */
function Gate() {
  const [v, setV] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const enter = async () => {
    if (busy || !v.trim()) return;
    setErr(''); setBusy(true);
    try {
      const text = await unlock(LOCK!, v);
      if (text === null) return setErr(t.gate.wrong);
      await store.replace('own', await readFile(text, store.repo));
      swap({ slot: 'own', view: 'tree', d: 'me', p: undefined, m: undefined });
    } catch { setErr(t.gate.fail); } finally { setBusy(false); }
  };
  return (
    <main className="start">
      <Langs />
      <form noValidate onSubmit={(e) => { e.preventDefault(); void enter(); }}>
        <p className="brand">{t.app}</p>
        <h1>{t.start.title}</h1>
        <label className="f">{t.gate.password}<input type="text" value={v} autoFocus autoCapitalize="none" autoComplete="off" autoCorrect="off" spellCheck={false} aria-invalid={!!err} onChange={(e) => { setErr(''); setV(e.target.value); }} /></label>
        <div className="big"><button className="btn pri" aria-disabled={busy}>{busy ? t.loading : t.gate.enter}</button></div>
        {err && <p className="warn" role="alert">{err}</p>}
      </form>
    </main>
  );
}
function Start() {
  const s = useStore(), r = useRoute(), who = useUser();
  const [err, setErr] = useState('');
  const file = <FileButton label={t.start.file} className="lnk" onError={setErr} />;
  return (
    <main className="start">
      <Langs />
      <div>
        <p className="brand">{t.app}</p>
        <h1>{t.start.title}</h1>
        {who === undefined ? <p className="mu">{t.loading}</p> : who ? <Shelves who={who} /> : hasCloud
          // Лише вхід: дерево тут спільне. Те, що вже лежить у браузері, лишається під рукою
          ? <Enter>{s.own && <button type="button" className="lnk" onClick={() => void openSlot('own')}>{t.start.cont}</button>}{s.unreadable && s.unreadable !== 'closed' && file}</Enter>
          : <>
            <div className="big">
              {s.own ? <button className="btn pri" onClick={() => void openSlot('own')}>{t.start.cont}</button> : <button className="btn pri" onClick={() => openLayer({ d: 'start' })}>{t.start.own}</button>}
              <button className="btn" onClick={() => void openSlot('example')}>{t.start.example}</button>
            </div>
            {file}
          </>}
        {(err || s.unreadable) && <p className="warn" role="alert">{err || (s.unreadable === 'closed' ? t.cloud.closed : t.start.unreadable[s.unreadable!])}</p>}
        {!s.durable && <p className="warn">{t.bar.memory}</p>}
        {!hasCloud && <p className="mu">{t.start.trial}</p>}
      </div>
      {r.d === 'start' && <StartForm />}
    </main>
  );
}
function StartForm() {
  const who = useUser();
  const [v, put] = useState({ given: '', patronymic: '', surname: '', birth: '', sex: '' as Sex | '', ...drafts.get<{ given: string }>('start') });
  const setV = (n: typeof v) => { put(n); drafts.set('start', n); };
  const [err, setErr] = useState(''), names = useNameCase();
  const go1 = async () => {
    if (!v.given.trim() && !v.surname.trim()) return setErr(t.form.needName.split('.')[0]!);
    const tree = startTree({ sex: v.sex || 'u', name: { given: nameCase(v.given), patronymic: nameCase(v.patronymic), surname: nameCase(v.surname) }, birth: parseDate(v.birth), living: true, origin: t.panel.byYou, status: 'family' }, t.start.mine);
    names.done();
    if (who) { try { await publish(tree); drafts.delete('start'); } catch { setErr(t.cloud.errors.net); } return; }
    drafts.delete('start');
    await store.replace('own', tree);
    swap({ slot: 'own', view: 'tree', d: undefined });
  };
  const f = (k: 'given' | 'patronymic' | 'surname') => ({ value: v[k], onChange: (e: { target: { value: string } }) => { names.typed(); setErr(''); setV({ ...v, [k]: e.target.value }); }, onBlur: () => names.left(v[k], (s) => setV({ ...v, [k]: s })), type: 'text', autoCapitalize: 'words', autoComplete: 'off' });
  return (
    <Dialog label={t.start.who} onClose={closeLayer}>
      <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void go1(); }}>
        <header><h2>{t.start.who}</h2><button type="button" className="ic" aria-label={t.form.close} onClick={closeLayer}>×</button></header>
        <div className="fb">
          <label className="f">{t.form.given}<input data-first {...f('given')} aria-invalid={!!err} /></label><label className="f">{t.form.patronymic}<input {...f('patronymic')} /></label>
          <label className="f">{t.form.surname}<input {...f('surname')} /></label><DateField label={t.form.birth} value={v.birth} onChange={(birth) => setV({ ...v, birth })} exact />
          <Choice label={t.form.sex} value={v.sex} options={(['f', 'm', 'u'] as const).map((s) => [s, t.form.sexes.default[s]])} onChange={(sex) => setV({ ...v, sex })} />
        </div>
        <footer><div className="msgs" role="status">{err && <p className="warn">{err}</p>}</div><div className="acts end"><button className="btn pri">{t.start.go}</button></div></footer>
      </form>
    </Dialog>
  );
}
/** Відкриває дерево з файла. Своє, яке вже є, замінює лише після згоди. */
function FileButton({ label, className, onError }: { label: string; className: string; onError: (m: string) => void }) {
  const s = useStore();
  const [next, setNext] = useState<{ text: string; tree: Tree } | null>(null);
  const put = async (text: string) => { const tree = await readFile(text, store.repo); await store.replace('own', tree); swap({ slot: 'own', view: 'tree', d: undefined, p: undefined, m: undefined }); };
  const fail = (e: unknown) => onError(e instanceof BadTree && e.reason === 'newer' ? t.menu.newerFile : t.menu.badFile);
  const pick = async (f?: File) => {
    if (!f) return;
    onError('');
    try {
      const text = await f.text();
      if (s.own || s.unreadable) setNext({ text, tree: await readFile(text, new MemoryRepository()) }); else await put(text);
    } catch (e) { fail(e); }
  };
  return (
    <>
      <label className={`${className} file`}>{label}<input type="file" accept=".json,.txt,application/json,text/plain" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} /></label>
      {next && (
        <Dialog label={t.menu.swap} onClose={() => setNext(null)}>
          <div className="form"><header><h2>{t.menu.swap}</h2></header>
            <div className="fb"><p className="wide">{t.menu.swapWhat(stock(s.own?.title) || t.start.mine, s.own?.people ?? 0, stock(next.tree.title), Object.keys(next.tree.persons).length)}</p></div>
            <footer><div className="acts end"><button className="btn" data-first onClick={() => setNext(null)}>{t.menu.swapNo}</button><button className="btn bad" onClick={() => { setNext(null); void put(next.text).catch(fail); }}>{t.menu.swapYes}</button></div></footer></div>
        </Dialog>
      )}
    </>
  );
}

// ---------- робоче місце ----------
function Workspace() {
  const s = useStore(), r = useRoute();
  const root = r.c && s.open!.tree.persons[r.c] ? r.c : s.open!.tree.me;
  const o = useMemo(() => (root === s.open!.tree.me ? s.open! : { ...s.open!, root, at: kinship(s.open!.ix, root) }), [s.open, root]);
  const wide = useWide();
  const ui = useTreeUi(o, wide);
  const [toast, setToast] = useState<{ m: string; undo: boolean; n: number } | null>(null);
  const say = useCallback((m: string, undo = false) => setToast((x) => ({ m, undo, n: (x?.n ?? 0) + 1 })), []);
  useEffect(() => { if (!toast) return; const h = setTimeout(() => setToast(null), toast.undo ? 9000 : 5000); return () => clearTimeout(h); }, [toast]);
  useEffect(() => { if (s.outside) say(s.by ? t.cloud.changed(s.by) : isLocal(o.slot) ? t.bar.outside : t.cloud.fresh); }, [s.outside]);
  useEffect(() => { if (s.lost.length) say(t.bar.lost(s.lost.map((c) => actText(c.label)).join('; '))); }, [s.lost]);
  // Хто просив, доки нас не було, того видно з числа на кнопці; кажемо лише про нових
  const asked = useRef(s.asks);
  useEffect(() => { const was = asked.current, now = asked.current = s.asks; if (was && now?.name && (now.n > was.n || (now.n === was.n && now.name !== was.name))) say(t.cloud.asks(now.name)); }, [s.asks]);
  useNewer(!r.d && !r.m, async () => { await store.flush(); if (!store.dirty) { ui.keep(); location.reload(); } });
  const ctx = useMemo(() => ({ o, ui, say }), [o, ui, say]);
  const gone = !!r.p && !o.tree.persons[r.p];
  useEffect(() => { if (gone) swap({ p: undefined }); }, [gone]);
  // Щойно доданого завжди видно: розкриваємо його групу, коли форма закрилася (V-13)
  useEffect(() => { if (!r.d && justAdded.current) { const id = justAdded.current; justAdded.current = null; if (o.tree.persons[id] && r.view === 'tree') { ui.reveal(o, id, false); refocus(id); } } }, [r.d, o]);
  return <Shared.Provider value={ctx}><Shell toast={toast} setToast={setToast} person={gone ? undefined : r.p} wide={wide} /></Shared.Provider>;
}

function Shell({ toast, setToast, person, wide }: { toast: { m: string; undo: boolean; n: number } | null; setToast: (x: null) => void; person?: Id; wide: boolean }) {
  const s = useStore(), r = useRoute();
  const { o, ui, say } = useCtx();
  const { undo, redo } = useAct();
  const finds = Object.values(o.tree.proposals).filter((p) => pendingItems(p) > 0).length;
  const mats = Object.keys(o.tree.materials).length;
  // Сторінку відкрито чи оновлено з панеллю: людину не має бути ані за краєм, ані під панеллю
  useEffect(() => {
    if (r.view !== 'tree' || !person) return;
    const h = setTimeout(() => ui.reveal(o, person), 60);
    return () => clearTimeout(h);
  }, [r.view]);
  const pick = useCallback((id: Id, host: Id) => { ui.hold(host); openPerson(id); ui.reveal(o, id, false); }, [o, ui]);
  const add = (kind: string, id: Id) => openLayer({ d: `add.${kind}.${id}` });
  const nav: [ViewName, string, number][] = [['tree', t.nav.tree, 0], ['materials', t.nav.materials, mats], ...(o.slot === 'example' || Object.keys(o.tree.proposals).length ? [['finds', t.nav.finds, finds] as [ViewName, string, number]] : [])];
  const [a = '', b = '', c = '', d] = (r.d ?? '').split('.');
  const save = async () => {
    try {
      const text = await writeFile(o.tree, store.repo, o.slot), name = `rodovid-${new Date().toISOString().slice(0, 10)}`;
      if (LOCK && await share(new File([text], `${name}.txt`, { type: 'text/plain' }))) return;
      saveAs(new Blob([text], { type: 'application/json' }), `${name}.json`); say(t.done.saved);
    } catch { say(t.bar.failed); }
  };
  // Звичні Ctrl+Z і Ctrl+Shift+Z; у полі вводу вони лишаються за текстом
  const keys = useRef({ undo, redo });
  keys.current = { undo, redo };
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (e.code !== 'KeyZ' && e.code !== 'KeyY') || (e.target as HTMLElement).closest('input,textarea,select') || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      keys.current[e.code === 'KeyY' || e.shiftKey ? 'redo' : 'undo']();
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, []);
  const tree = { sel: person, onPick: pick, onFinds: () => go({ slot: o.slot, view: 'finds' }), onAdd: add };
  const toMe = () => { if (r.view !== 'tree' || r.c) go({ slot: o.slot, view: 'tree' }); if (r.c) return; ui.reveal(o, o.tree.me); };
  return (
    <div className="app">
      {s.failed && <div className="ban bad" role="alert"><span>{t.bar.failed}</span><button className="lnk" onClick={() => store.persist()}>{t.bar.retry}</button><button className="lnk" onClick={() => void save()}>{t.bar.file}</button></div>}
      {!s.durable && !s.failed && o.slot === 'own' && <div className="ban"><span>{t.bar.memory}</span><button className="lnk" onClick={() => void save()}>{t.bar.file}</button></div>}
      {LOCK && o.undo.length > 0 && <div className="ban"><span>{t.gate.mine}</span><button className="lnk" onClick={() => void save()}>{t.gate.send}</button></div>}
      <header className="hd">
        <button className="brand" onClick={LOCK ? toMe : () => go({ view: 'tree' })} title={LOCK ? t.tree.me : t.nav.home}>{stock(o.tree.title) || t.app}</button>
        {o.slot === 'example' && <div className="ex"><span>{t.bar.example}</span><button className="lnk" onClick={() => (s.own ? void openSlot('own') : go({ view: 'tree', d: 'start' }))}>{s.own ? t.start.cont : t.bar.own}</button></div>}
        <nav aria-label={t.nav.label}>{nav.map(([k, l, n]) => <button key={k} aria-current={r.view === k ? 'page' : undefined} onClick={() => go({ slot: o.slot, view: k, c: r.c })}>{l}{n > 0 && <small className={k === 'finds' ? 'hot' : ''}>{n}</small>}</button>)}</nav>
        {r.view !== 'materials' && <Search onPick={(id) => { openPerson(id, 'tree'); ui.reveal(o, id); }} />}
        {(wide || o.undo.length > 0 || o.redo.length > 0) && <div className="hist" role="group" aria-label={t.tree.history}>
          <Step icon="undo" label={t.tree.undo} what={o.undo.at(-1)?.label} onClick={undo} />
          <Step icon="redo" label={t.tree.redo} what={o.redo.at(-1)?.label} onClick={redo} />
        </div>}
        {o.can.host && <button className="ic share" aria-label={s.asks?.n ? `${t.cloud.share}, ${t.cloud.asking(s.asks.n)}` : t.cloud.share} title={t.cloud.share} onClick={() => openLayer({ d: 'share' })}><Icon name="share" /><span>{t.cloud.share}</span>{!!s.asks?.n && <small className="hot">{s.asks.n}</small>}</button>}
        <button className="ic menu" aria-label={t.menu.open} title={t.menu.open} onClick={() => openLayer({ d: 'menu' })}><Icon name="more" /></button>
      </header>
      <div className="body">
        <main>
          {r.view === 'tree' && (
            <>
              <Tools wide={wide} />
              {ui.look === 'list' ? <Steps key={o.root} {...tree} /> : ui.look === 'scheme' ? <Scheme key={`${o.root}/${wide}`} wide={wide} {...tree} /> : <Family key={`${o.root}/${wide}`} wide={wide} {...tree} />}
            </>
          )}
          {r.view === 'materials' && <Materials />}
          {r.view === 'finds' && <Finds onExample={() => void openSlot('example').then(() => go({ slot: 'example', view: 'finds' }))} />}
        </main>
        {person && <><button className="shade" aria-hidden="true" tabIndex={-1} onClick={closePanel} /><Panel id={person} /></>}
      </div>
      {o.can.edit && a === 'add' && o.tree.persons[c] && <PersonForm key={r.d} kind={b as 'father'} of={c} union={d && o.tree.unions[d] ? d : undefined} />}
      {o.can.edit && a === 'edit' && o.tree.persons[b] && <PersonForm key={r.d} kind="edit" of={b} />}
      {o.can.edit && a === 'remove' && o.tree.persons[b] && b !== o.tree.me && <Remove id={b} />}
      {o.can.edit && a === 'file' && <FileForm person={o.tree.persons[b] ? b : undefined} />}
      {a === 'menu' && <Menu onSave={() => void save()} />}
      {a === 'me' && <Me />}
      {a === 'name' && canName(o) && <Rename />}
      {a === 'share' && !isLocal(o.slot) && <ShareDialog />}
      {r.m && <Viewer id={r.m} />}
      <div className="toast" role="status">{toast && <div key={toast.n}><span>{toast.m}</span>{toast.undo && o.undo.length > 0 && <button onClick={() => { setToast(null); undo(); }}>{t.tree.undo}</button>}<button className="ic" aria-label={t.form.close} onClick={() => setToast(null)}>×</button></div>}</div>
    </div>
  );
}

/** Стрілка назад чи вперед. На широкому екрані завжди на місці, до першої зміни бліді; на телефоні з'являються парою. Підказка каже, що саме зміниться. */
function Step({ icon, label, what, onClick }: { icon: 'undo' | 'redo'; label: string; what?: string; onClick: () => void }) {
  return <button className="ic" aria-label={label} title={what ? `${label}: ${actText(what)}` : label} aria-disabled={!what} onClick={what ? onClick : undefined}><Icon name={icon} /></button>;
}
function Search({ onPick }: { onPick: (id: Id) => void }) {
  const { o } = useCtx(), words = useKin();
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  // За іменем, а тоді за спорідненістю: «бабуся», «прадід»
  const say = norm(q), hits = say ? [...new Set([...search(o.ix, q), ...(say.length > 2 ? [...o.kin.place.keys()].filter((id) => norm(words(id)).split(' ').some((w) => w.startsWith(say))) : [])])].slice(0, 50) : [];
  const move = (e: React.KeyboardEvent, d: number) => { const l = [...box.current!.querySelectorAll<HTMLElement>('input,li button')], i = l.indexOf(document.activeElement as HTMLElement); e.preventDefault(); l[(i + d + l.length) % l.length]?.focus(); };
  const pick = (id: Id) => { setQ(''); onPick(id); };
  return (
    <div className="search" ref={box} onKeyDown={(e) => { if (e.key === 'Escape') { setQ(''); } else if (e.key === 'ArrowDown') move(e, 1); else if (e.key === 'ArrowUp') move(e, -1); }} onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as globalThis.Node)) setTimeout(() => setQ(''), 150); }}>
      <input type="search" value={q} placeholder={t.search.label} aria-label={t.search.label} autoComplete="off" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) pick(hits[0]); }} />
      {q.trim() && <div className="res">{hits.length ? <ul>{hits.map((id) => <li key={id}><Hit id={id} onPick={pick} /></li>)}</ul> : <p role="status">{t.search.none}</p>}</div>}
    </div>
  );
}
function Hit({ id, onPick }: { id: Id; onPick: (id: Id) => void }) {
  const f = useFace(id), words = useKin();
  return <button onClick={() => onPick(id)}><FullName f={f} /><small>{[lifeYears(f), words(id)].filter(Boolean).join(' · ')}</small></button>;
}

function Remove({ id }: { id: Id }) {
  const { o } = useCtx();
  const { commit } = useAct();
  const f = face(o.ix, id), im = removalImpact(o.tree, id), n = given(f.name) || named(f.name);
  const names = (ids: Id[]) => ids.map((x) => short(face(o.ix, x).name)).join(', ');
  const far = im.lost.filter((x) => !im.orphans.includes(x));
  const list = [im.facts && t.remove.facts(im.facts), im.materials && t.remove.mats(im.materials), im.orphans.length && t.remove.orphans(names(im.orphans)), far.length && t.remove.lost(far.length - 4, names(far.slice(0, 4)))].filter(Boolean) as string[];
  const yes = () => {
    // Картка зникає, тож тримаємо на місці найближчого родича: того, від кого до неї йшла лінія
    const host = o.at.place.get(id)?.host, anchor = host === id && !im.keeps ? o.at.path.get(id)?.at(-2) : host;
    closeLayer(); commit(removePerson(o.tree, id, act('removed', n)), anchor); };
  return (
    <Dialog label={t.remove.title(n)} onClose={closeLayer}>
      <div className="form"><header><h2>{t.remove.title(n)}</h2></header>
        <div className="fb"><div className="wide">{im.keeps && <p>{t.remove.keeps}</p>}{list.length ? <><p>{im.keeps ? t.remove.gone : t.remove.with}</p><ul className="dots">{list.map((x) => <li key={x}>{x}</li>)}</ul></> : !im.keeps && <p>{t.remove.nothing}</p>}<p className="mu">{t.remove.undo}</p></div></div>
        <footer><div className="acts end"><button className="btn" data-first onClick={closeLayer}>{t.remove.no}</button><button className="btn bad" onClick={yes}>{t.remove.yes}</button></div></footer></div>
    </Dialog>
  );
}

/** Віддає файл у меню «Поділитися» телефона. false — браузер так не вміє, лишається звичайне збереження. */
async function share(f: File): Promise<boolean> {
  if (!navigator.canShare?.({ files: [f] })) return false;
  try { await navigator.share({ files: [f] }); return true; } catch (e) { return (e as Error).name === 'AbortError'; }
}

/** Назва в дерева одна на всіх, тож у спільному її змінює власник. */
const canName = (o: Open) => !LOCK && o.slot !== 'example' && o.can.own;
function Rename() {
  const { o } = useCtx();
  const [v, setV] = useState(stock(o.tree.title));
  return (
    <Dialog label={t.menu.rename} onClose={closeLayer}>
      <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); closeLayer(); store.rename(v.trim().replace(/\s+/g, ' ') || t.start.mine); }}>
        <header><h2>{t.menu.rename}</h2><button type="button" className="ic" aria-label={t.form.close} onClick={closeLayer}>×</button></header>
        <div className="fb"><input className="wide" data-first type="text" aria-label={t.menu.rename} placeholder={t.start.mine} autoComplete="off" maxLength={60} value={v} onChange={(e) => setV(e.target.value)} onFocus={(e) => e.target.select()} /></div>
        <footer><div className="acts end"><button className="btn pri">{t.form.save}</button></div></footer>
      </form>
    </Dialog>
  );
}

/** «Хто ви?»: дерево з погляду іншої людини. Самі відомості не змінюються. */
function Me() {
  const { o } = useCtx();
  const [q, setQ] = useState('');
  const hits = q.trim() ? search(o.ix, q, 10) : readers(o.ix, o.kin);
  return (
    <Dialog label={t.menu.which} onClose={closeLayer}>
      <div className="form"><header><h2>{t.menu.which}</h2><button className="ic" aria-label={t.form.close} onClick={closeLayer}>×</button></header>
        <div className="fb"><div className="wide who1">
          <ul>{hits.map((id) => <li key={id}><Who id={id} onPick={() => { closeLayer(); store.sitAs(id); }} /></li>)}</ul>
          {!hits.length && <p role="status">{t.search.none}</p>}
          <input type="search" value={q} placeholder={t.search.label} aria-label={t.search.label} autoComplete="off" onChange={(e) => setQ(e.target.value)} />
          <p className="mu">{t.gate.absent}</p>
        </div></div></div>
    </Dialog>
  );
}
function Who({ id, onPick }: { id: Id; onPick: () => void }) {
  const f = useFace(id), { o } = useCtx();
  return <button className="btn" aria-pressed={id === o.tree.me} onClick={onPick}><span><FullName f={f} /></span><small>{lifeYears(f)}</small></button>;
}

/** Лічильник часу бачить лише ведучий показу: адреса з «?host». */
const HOST = new URLSearchParams(location.search).has('host');
function Menu({ onSave }: { onSave: () => void }) {
  const { o } = useCtx();
  const [err, setErr] = useState(''), [sure, setSure] = useState(false);
  const own = o.slot === 'own', shared = !isLocal(o.slot), who = useUser(), owns = shared && o.can.own;
  // Час від створення дерева до п'ятого родича — для сценарію показу (OKR-2)
  const adds = o.undo.filter((c) => c.ops.some((x) => x.table === 'persons' && !x.before && x.after));
  const began = parseInt(o.tree.me.replace(/-/g, '').slice(0, 12), 16), fifth = adds[4] ? Date.parse(adds[4].at) : 0, sec = Math.round((fifth - began) / 1000);
  const reset = async () => { closeLayer(); await store.replace('example', make()); go({ slot: 'example', view: 'tree' }); };
  const wipe = async () => { await store.repo.remove('own'); store.state.open = null; closeLayer(); store.close(); go({ view: 'tree' }); };
  const quit = async () => {
    await store.flush();
    try { if (owns) await deleteTree(o.slot, o.tree); else await removeMember(o.slot, who!.id); } catch { return setErr(t.cloud.errors.net); }
    closeLayer(); store.close(); go({ view: 'tree' });
  };
  return (
    <Dialog label={t.menu.title} onClose={closeLayer}>
      <div className="form"><header><h2>{t.menu.title}</h2><button className="ic" aria-label={t.form.close} onClick={closeLayer}>×</button></header>
        <div className="fb"><div className="wide">
          <div className="acts col list">
            {shared && !o.can.host && <button className="btn" onClick={() => openLayer({ d: 'share' })}>{t.cloud.who}</button>}
            {own && who && <MoveButton />}
            {(own || shared) && <button className="btn two" onClick={() => openLayer({ d: 'me' })}>{t.menu.me}<small>{named(face(o.ix, o.tree.me).name)}</small></button>}
            {canName(o) && <button className="btn two" onClick={() => openLayer({ d: 'name' })}>{t.menu.rename}<small>{stock(o.tree.title) || t.start.mine}</small></button>}
            {o.can.edit && <button className="btn" onClick={onSave}>{LOCK && o.undo.length ? t.gate.send : t.menu.save}</button>}
            {!LOCK && <><button className="btn" onClick={() => go({ view: 'tree' })}>{who ? t.menu.trees : t.nav.home}</button>
            {!shared && <FileButton label={t.menu.load} className="btn" onError={setErr} />}</>}
          </div>
          <Choice label={t.menu.lang} value={lang} options={(Object.keys(LANGS) as Lang[]).map((l) => [l, LANGS[l]])} onChange={setLang} />
          <Choice label={t.menu.look} value={look} options={(['auto', 'light', 'dark'] as Look[]).map((l) => [l, t.menu.looks[l]])} onChange={setLook} />
          {own && <p className="mu">{t.menu.where}</p>}
          <div className="acts col list">
            {shared && (sure ? <div className="note"><p>{owns ? t.cloud.dropSure : t.cloud.quitSure}</p><div className="acts"><button className="btn" onClick={() => setSure(false)}>{t.menu.wipeNo}</button><button className="btn bad" onClick={() => void quit()}>{owns ? t.cloud.drop : t.cloud.quit}</button></div></div> : <button className="btn bad" onClick={() => setSure(true)}>{owns ? t.cloud.drop : t.cloud.quit}</button>)}
            {!own && !shared && <button className="btn" onClick={() => void reset()}>{t.menu.reset}</button>}
            {own && (sure ? <div className="note"><p>{LOCK ? t.gate.resetSure : t.menu.wipeSure}</p><div className="acts"><button className="btn" onClick={() => setSure(false)}>{t.menu.wipeNo}</button><button className="btn bad" onClick={() => void wipe()}>{LOCK ? t.gate.reset : t.menu.wipeYes}</button></div></div> : <button className="btn bad" onClick={() => setSure(true)}>{LOCK ? t.gate.reset : t.menu.wipe}</button>)}
          </div>
          {err && <p className="warn" role="alert">{err}</p>}
          {own && HOST && <p className="mu">{fifth ? t.menu.five(t.menu.time(Math.floor(sec / 60), sec % 60)) : t.menu.notFive(adds.length)}</p>}
        </div></div></div>
    </Dialog>
  );
}

/** Помилка на екрані не чіпає збереженого дерева. */
export class Guard extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? <div className="wait"><p>{t.oops}</p><button className="btn" onClick={() => location.reload()}>{t.reload}</button></div> : this.props.children; }
}
