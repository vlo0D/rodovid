import { useEffect, useRef, useState } from 'react';
import type { Id } from '../core/types';
import { addGuests, admit, dropGuest, isLive, kinOf, knock, linkUrl, removeMember, setLink, setRole, setShare, signOut, type Kin, type Knock, type Right } from '../data/cloud';
import { store, useStore } from '../data/store';
import { ownName, t } from '../i18n';
import { copy, Enter, said, useBusy, useUser } from './Account';
import { Dialog, FullName, Icon, useCtx, useFace } from './kit';
import { Choice } from './PersonForm';
import { closeLayer, go, swap } from './route';

const seen = () => document.visibilityState === 'visible';

/** Сторінка за посиланням. Без входу не видно нічого; хто вже в дереві або чию пошту додали, той іде просто туди. */
export function Join({ token }: { token: string }) {
  const who = useUser();
  /** Без входу знаємо лише, чи діє посилання. */
  const [live, setLive] = useState<boolean>(), [state, setState] = useState<Knock['state']>();
  const { busy, err, run } = useBusy();
  const got = (k: Knock) => {
    if (k.state === 'in') swap({ join: undefined, slot: k.tree, view: 'tree', d: k.person ? undefined : 'me' }); else setState(k.state);
  };
  useEffect(() => {
    setState(undefined);
    if (who) void run(async () => got(await knock(token))); else if (who === null) void run(async () => setLive(await isLive(token)));
  }, [token, who?.id, who === undefined]);
  // Щойно впустять, дерево відкриється саме
  useEffect(() => {
    if (state !== 'waiting') return;
    const ask = () => { if (seen()) void knock(token).then(got, () => {}); }, h = setInterval(ask, 5000);
    document.addEventListener('visibilitychange', ask);
    return () => { clearInterval(h); document.removeEventListener('visibilitychange', ask); };
  }, [state, token]);
  const home = <button className="btn" onClick={() => go({ view: 'tree' })}>{t.nav.home}</button>;
  return (
    <div>
      <p className="brand">{t.app}</p>
      <h1>{t.start.title}</h1>
      {who === null && live !== undefined ? <Enter guest={live} title={live ? t.cloud.enterTo : t.cloud.offOut} />
        : who && state && state !== 'in' ? <>
          <p role="status">{state === 'new' ? t.cloud.closedTo : state === 'waiting' ? t.cloud.sent : state === 'refused' ? t.cloud.refused : state === 'mixed' ? t.cloud.mixed : t.cloud.off}</p>
          <div className="big">{state === 'new' ? <button className="btn pri" aria-disabled={busy} onClick={() => void run(async () => got(await knock(token, true)))}>{t.cloud.ask}</button> : state !== 'waiting' && home}</div>
          <p className="mu">{who.name}, {who.email} · <button className="lnk" onClick={() => void signOut()}>{t.cloud.leave}</button></p>
        </> : err ? <div className="big"><button className="btn pri" onClick={() => location.reload()}>{t.bar.retry}</button></div> : <p className="mu">{t.loading}</p>}
      {err && <p className="warn" role="alert">{err}</p>}
    </div>
  );
}

function Named({ id }: { id: Id }) { return <FullName f={useFace(id)} />; }

/** «Поділитися»: хто просить, посилання, пошти, хто вже бачить дерево. Хто не впускає, той бачить лише людей. */
export function ShareDialog() {
  const { o } = useCtx(), s = useStore(), { host, own } = o.can;
  const [kin, setKin] = useState<Kin | null>(null), [sure, setSure] = useState(''), [copied, setCopied] = useState(false), [mail, setMail] = useState(''), [err, setErr] = useState('');
  const turn = useRef(0), left = useRef(0), line = useRef(Promise.resolve());
  // Відповідь, яку випередила новіша дія, вже не показуємо
  const load = async () => { const n = ++turn.current, k = await kinOf(o.slot); if (n === turn.current) setKin(k); };
  /** Дії йдуть одна за одною; next показує зміну одразу, а сервер потім каже, як є насправді. */
  const act = (f: () => Promise<unknown>, next?: (k: Kin) => Kin) => {
    turn.current++; left.current++;
    setSure(''); setErr('');
    if (next) setKin((k) => k && next(k));
    line.current = line.current.then(f).then(() => {}, (e) => setErr(said(e))).then(async () => {
      if (--left.current) return;
      await load().catch(() => {});
      void store.check();
    });
  };
  useEffect(() => { if (!left.current) load().catch((e) => setErr(said(e))); }, [s.asks?.n, s.asks?.name, host]);
  useEffect(() => { const h = setInterval(() => { if (seen() && !left.current) load().catch(() => {}); }, 5000); return () => clearInterval(h); }, []);

  const url = kin?.link ? linkUrl(kin.link) : '';
  const take = async () => { if (await copy(url)) setCopied(true); else document.querySelector<HTMLInputElement>('.link input')?.select(); };
  // Системне вікно «Надіслати» може й підвести, тож скопіювати можна завжди
  const send = async () => { try { await navigator.share({ title: t.app, text: t.cloud.letter(ownName(o.tree.title)), url }); } catch (e) { if ((e as Error).name !== 'AbortError') await take(); } };
  const add = () => {
    const all = mail.split(/[\s,;]+/).filter(Boolean), bad = all.find((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    if (bad || !all.length) return setErr(bad ? `${t.cloud.errors.email} ${bad}` : t.cloud.errors.email);
    act(async () => { await addGuests(o.slot, all); setMail(''); });
  };
  const x = (id: string, name: string, f: () => Promise<unknown>) => (sure === id
    ? <button className="btn bad" onClick={() => act(f, (k) => ({ ...k, members: k.members.filter((m) => m.id !== id), guests: k.guests.filter((g) => g.email !== id) }))}>{t.cloud.remove}</button>
    : <button className="ic" aria-label={`${t.cloud.remove}: ${name}`} title={t.cloud.remove} onClick={() => setSure(id)}>×</button>);
  const answer = (id: string, yes: boolean) => act(() => admit(o.slot, id, yes), (k) => ({ ...k, asks: k.asks.filter((a) => a.id !== id) }));
  const rule = (r: Pick<Kin, 'door' | 'fresh'>) => act(() => setShare(o.slot, r.door, r.fresh), (k) => ({ ...k, ...r }));
  const link = (on: boolean) => { setCopied(false); act(() => setLink(o.slot, on)); };
  const role = (id: string, name: string, v: Right) => (own
    ? <select className="rl" aria-label={`${t.cloud.right}: ${name}`} value={v} onChange={(e) => { const r = e.target.value as Right; act(() => setRole(o.slot, id, r), (k) => ({ ...k, members: k.members.map((m) => (m.id === id ? { ...m, role: r } : m)), guests: k.guests.map((g) => (g.email === id ? { ...g, role: r } : g)) })); }}>{(['viewer', 'editor'] as const).map((r) => <option key={r} value={r}>{t.cloud.roles[r]}</option>)}</select>
    : <span className="mu">{t.cloud.roles[v]}</span>);
  const where = (m: Kin['members'][number]) => !!m.person && !!o.tree.persons[m.person];
  const title = host ? t.cloud.shareTree : t.cloud.who;
  return (
    <Dialog label={title} onClose={closeLayer}>
      <div className="form"><header><h2>{title}</h2><button className="ic" aria-label={t.form.close} onClick={closeLayer}>×</button></header>
        <div className="fb"><div className="wide sh">
          {!kin && !err && <p className="mu">{t.loading}</p>}
          {kin?.host && <>
            {kin.asks.length > 0 && <section aria-label={t.cloud.asking(kin.asks.length)}><h3>{t.cloud.asking(kin.asks.length)}</h3><ul className="kins asks">{kin.asks.map((a) => <li key={a.id}>
              <div><b>{a.name}</b><small>{a.email}{!a.sure && `, ${t.cloud.unsure}`}</small></div>
              <div className="acts"><button className="btn pri" aria-label={`${t.cloud.admit}: ${a.name}`} onClick={() => answer(a.id, true)}>{t.cloud.admit}</button><button className="btn" aria-label={`${t.cloud.refuse}: ${a.name}`} onClick={() => answer(a.id, false)}>{t.cloud.refuse}</button></div>
            </li>)}</ul></section>}
            {url ? <>
              <div className="pw link"><label className="f">{t.cloud.link}<input type="text" readOnly value={url} onFocus={(e) => e.target.select()} /></label>
                <button className={`ic${copied ? ' ok' : ''}`} aria-label={copied ? t.cloud.copied : t.cloud.copy} title={copied ? t.cloud.copied : t.cloud.copy} onClick={() => void take()}><Icon name={copied ? 'done' : 'copy'} /></button>
                <span className="mu" role="status">{copied && t.cloud.copied}</span></div>
              {!!navigator.share && <button className="btn pri" onClick={() => void send()}>{t.cloud.send}</button>}
            </> : <div className="off"><p className="mu">{t.cloud.linkOff}</p>{own && <button className="btn" onClick={() => link(true)}>{t.cloud.linkOn}</button>}</div>}
            <p className="mu">{t.cloud.living}</p>
            <form className="mail" noValidate onSubmit={(e) => { e.preventDefault(); add(); }}>
              <label className="f">{t.cloud.mail}<input type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} aria-describedby="mail-why" value={mail} onChange={(e) => { setErr(''); setMail(e.target.value); }} /></label>
              <button className="btn">{t.cloud.add}</button>
              <p className="mu" id="mail-why">{t.cloud.mailWhy}</p>
            </form>
          </>}
          {err && <p className="warn" role="alert">{err}</p>}
          {kin && <section aria-label={t.cloud.who}>{host && <h3>{t.cloud.who}</h3>}<ul className="kins">
            {kin.members.map((m) => <li key={m.id}>
              <div><b>{m.name}</b><small>{m.me ? t.you : where(m) && <Named id={m.person!} />}{m.by && `${m.me || where(m) ? ' · ' : ''}${t.cloud.letBy(m.by)}`}</small></div>
              {m.role === 'owner' ? <span className="mu">{t.cloud.roles.owner}</span> : role(m.id, m.name, m.role)}
              {own && !m.me && x(m.id, m.name, () => removeMember(o.slot, m.id))}</li>)}
            {kin.guests.map((g) => <li key={g.email}><div><span>{g.email}</span><small>{t.cloud.notYet}</small></div>{role(g.email, g.email, g.role)}{g.mine && x(g.email, g.email, () => dropGuest(o.slot, g.email))}</li>)}
          </ul></section>}
          {kin && own && <section className="rules">
            <Choice label={t.cloud.door} value={kin.door} options={[['owner', t.cloud.doors.owner], ['editor', t.cloud.doors.editor]]} onChange={(door) => rule({ door, fresh: kin.fresh })} />
            <Choice label={t.cloud.newRight} value={kin.fresh} options={[['viewer', t.cloud.news.viewer], ['editor', t.cloud.news.editor]]} onChange={(fresh) => rule({ door: kin.door, fresh })} />
            {url && (sure === 'link' ? <div className="note"><p>{t.cloud.linkSure}</p><div className="acts"><button className="btn" onClick={() => link(true)}>{t.cloud.linkNew}</button><button className="btn bad" onClick={() => link(false)}>{t.cloud.linkStop}</button></div></div>
              : <button className="lnk" onClick={() => setSure('link')}>{t.cloud.linkChange}</button>)}
          </section>}
        </div></div></div>
    </Dialog>
  );
}
