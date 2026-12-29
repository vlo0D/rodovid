import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { readers } from '../core/kinship';
import { nameCase } from '../core/text';
import { face } from '../core/tree';
import type { Id, Tree } from '../core/types';
import { CloudError, createTree, hasCloud, hasGoogle, invite, inviteInfo, joinTree, kinOf, myTrees, onUser, removeMember, revokeInvite, signIn, signOut, signUp, viaGoogle, type Kin, type Shelf, type User } from '../data/cloud';
import { readFile } from '../data/file';
import { came as back, inApp } from '../data/google';
import { MemoryRepository } from '../data/repository';
import { BadTree, readTree } from '../data/schema';
import { store, useStore } from '../data/store';
import { ownName, stock, t } from '../i18n';
import { Dialog, FullName, Icon, lifeYears, named, useCtx, useFace } from './kit';
import { closeLayer, go, openLayer, swap } from './route';

// ---------- хто ввійшов ----------
/** undefined — ще з'ясовуємо. */
let user: User | null | undefined = hasCloud ? undefined : null;
const subs = new Set<() => void>();
const setUser = (u: User | null) => { if (user?.id === u?.id && user !== undefined) return; user = u; subs.forEach((f) => f()); };
if (hasCloud) onUser(setUser).catch(() => setUser(null));
export const useUser = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => user);

const said = (e: unknown) => t.cloud.errors[e instanceof CloudError ? e.code : 'net'];
const copy = (s: string) => navigator.clipboard?.writeText(s).then(() => true, () => false) ?? Promise.resolve(false);
/** Дія, що чекає на сервер: одна за раз, з помилкою словами. */
function useBusy() {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const run = async (f: () => Promise<unknown>, word: (e: unknown) => string = said) => {
    if (busy) return;
    setBusy(true); setErr('');
    try { await f(); } catch (e) { setErr(word(e)); } finally { setBusy(false); }
  };
  return { busy, err, setErr, run };
}

const G = () => <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>;
/** Вхід і новий обліковий запис в одній формі. children — ще посилання в останній рядок. */
export function Enter({ fresh = false, title, children }: { fresh?: boolean; title?: string; children?: ReactNode }) {
  const [up, setUp] = useState(fresh), [v, setV] = useState({ name: '', email: '', password: '' });
  const { busy, err, setErr, run } = useBusy();
  const [google, setGoogle] = useState(true), [see, setSee] = useState(false);
  useEffect(() => { void hasGoogle().then(setGoogle); if (back?.failed) { back.failed = false; setErr(t.cloud.noGoogle); } }, []);
  const f = (k: keyof typeof v) => ({ value: v[k], onChange: (e: { target: { value: string } }) => { setErr(''); setV({ ...v, [k]: e.target.value }); } });
  const byGoogle = async () => {
    if (!inApp(navigator.userAgent, (navigator as { standalone?: boolean }).standalone)) return run(viaGoogle);
    setErr(t.cloud.inApp(await copy(location.href)));
  };
  const submit = () => {
    const email = v.email.trim();
    if ((up && !v.name.trim()) || !email || !v.password) return setErr(t.cloud.fill);
    if (up && v.password.length < 8) return setErr(t.cloud.errors.weak);
    setSee(false); // браузер пропонує зберегти пароль лише зі схованого поля
    void run(() => (up ? signUp(nameCase(v.name.trim()), email, v.password) : signIn(email, v.password)));
  };
  return (
    <form className="enter" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
      {title && <p className="lead">{title}</p>}
      {up && <label className="f">{t.cloud.name}<input type="text" autoComplete="name" autoCapitalize="words" {...f('name')} onBlur={() => { const name = nameCase(v.name); if (name !== v.name) setV({ ...v, name }); }} /></label>}
      <label className="f">{t.cloud.email}<input type="email" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} {...f('email')} /></label>
      <div className="pw"><label className="f">{t.cloud.password}<input type={see ? 'text' : 'password'} autoComplete={up ? 'new-password' : 'current-password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} {...f('password')} /></label>
        <button type="button" className="ic" aria-label={see ? t.cloud.hide : t.cloud.show} title={see ? t.cloud.hide : t.cloud.show} onMouseDown={(e) => e.preventDefault()} onClick={() => setSee(!see)}><Icon name={see ? 'shut' : 'eye'} /></button></div>
      {err && <p className="warn" role="alert">{err}</p>}
      <div className="big"><button className="btn pri" aria-disabled={busy}>{busy ? t.loading : up ? t.cloud.create : t.cloud.enter}</button>{google && <button type="button" className="btn goo" aria-disabled={busy} onClick={() => void byGoogle()}><G />{t.cloud.google}</button>}</div>
      <div className="lnks"><button type="button" className="lnk" onClick={() => { setErr(''); setUp(!up); }}>{up ? t.cloud.have : t.cloud.none}</button>{children}</div>
    </form>
  );
}
// ---------- мої дерева ----------
const openTree = (id: string) => go({ slot: id, view: 'tree' });
/** Кладе дерево на сервер і відкриває його звідти. */
export async function publish(tree: Tree, fileOf: (k: string) => Promise<Blob | undefined> = async () => undefined) { const id = await createTree(tree, fileOf); swap({ slot: id, view: 'tree', d: undefined, p: undefined, m: undefined }); }
/** Переносить дерево з браузера. Тут воно зникає лише тоді, коли на сервері вже все. */
async function moveOwn() {
  await store.flush();
  const own = await store.repo.load('own');
  if (!own || store.state.failed) throw new CloudError('net');
  const id = await createTree(readTree(own.tree), (k) => store.repo.getFile(k, 'own'));
  swap({ slot: id, view: 'tree', d: undefined, p: undefined, m: undefined });
  if (!(await store.open(id))) return;
  await store.repo.remove('own');
  store.forgetOwn();
}
export function MoveButton({ className = 'btn' }: { className?: string }) {
  const { busy, err, run } = useBusy();
  return <><button className={className} aria-disabled={busy} onClick={() => void run(moveOwn)}>{busy ? t.cloud.moving : t.cloud.move}</button>{err && <p className="warn" role="alert">{err}</p>}</>;
}
export function Shelves({ who }: { who: User }) {
  const s = useStore();
  const [list, setList] = useState<Shelf[] | null>(null);
  const { busy, err, run } = useBusy();
  useEffect(() => { void run(async () => setList(await myTrees())); }, [who.id]);
  const bring = async (f: File) => {
    const mem = new MemoryRepository(), tree = await readFile(await f.text(), mem);
    await publish(tree, (k) => mem.getFile(k));
  };
  return (
    <>
      <div className="big">
        {list?.map((x, i) => <button key={x.id} className={`btn two${i ? '' : ' pri'}`} onClick={() => openTree(x.id)}><span>{stock(x.title) || t.start.mine}</span><small>{t.cloud.people(x.people)}</small></button>)}
        {list && !list.length && s.own && <MoveButton className="btn pri" />}
        <button className={`btn${list && !list.length && !s.own ? ' pri' : ''}`} onClick={() => openLayer({ d: 'start' })}>{t.cloud.newTree}</button>
        <label className="btn file" aria-disabled={busy}>{busy && list ? t.cloud.moving : t.start.file}<input type="file" disabled={busy} accept=".json,.txt,application/json,text/plain" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void run(() => bring(f), (x) => (x instanceof BadTree ? (x.reason === 'newer' ? t.menu.newerFile : t.cloud.badFile) : said(x))); }} /></label>
        {!!list?.length && s.own && <MoveButton />}
      </div>
      {err && <p className="warn" role="alert">{err}</p>}
      <p className="mu">{who.name} · <button className="lnk" onClick={() => void signOut()}>{t.cloud.leave}</button></p>
    </>
  );
}

// ---------- запрошення ----------
/** Сторінка за посиланням від рідних. Хто ввійшов, іде просто в дерево: сервер упізнає учасника й не витрачає посилання. */
export function Join({ token }: { token: string }) {
  const who = useUser();
  // null — посилання вже не діє: або його відкривала ця сама людина, або чужа
  const [title, setTitle] = useState<string | null>(), [closed, setClosed] = useState(false);
  const { err, run } = useBusy();
  const enter = () => run(async () => {
    setClosed(false);
    const id = await joinTree(token);
    if (!id) return setClosed(true);
    const { members } = await kinOf(id);
    swap({ join: undefined, slot: id, view: 'tree', d: members.find((m) => m.me)?.person ? undefined : 'me' });
  });
  useEffect(() => {
    if (who) void enter(); else if (who === null) void run(async () => setTitle((await inviteInfo(token))?.title ?? null));
  }, [token, who?.id, who === undefined]);
  return (
    <div>
      <p className="brand">{t.app}</p>
      <h1>{title ? stock(title) || t.start.mine : t.start.title}</h1>
      {who && closed ? <><p>{t.cloud.stale}</p><button className="btn" onClick={() => go({ view: 'tree' })}>{t.nav.home}</button></>
        : who && err ? <div className="big"><button className="btn pri" onClick={() => void enter()}>{t.cloud.join}</button></div>
          : who || who === undefined || title === undefined ? !err && <p className="mu">{t.loading}</p>
            : title === null ? <><Enter title={t.cloud.again} /><p className="mu">{t.cloud.newLink}</p></> : <Enter fresh title={t.cloud.invited} />}
      {err && <p className="warn" role="alert">{err}</p>}
    </div>
  );
}

function Named({ id }: { id: Id }) { const f = useFace(id); return <><FullName f={f} /> </>; }
/** «Рідні в дереві»: хто бачить дерево, кого запрошено. Запрошує і прибирає власник. */
export function KinDialog() {
  const { o } = useCtx();
  const [kin, setKin] = useState<Kin | null>(null), [sure, setSure] = useState<string | null>(null);
  const { err, run } = useBusy();
  const load = async () => setKin(await kinOf(o.slot));
  useEffect(() => { void run(load); }, []);
  const owner = !!kin?.members.some((m) => m.me && m.role === 'owner');
  const x = (id: string, name: string, f: () => Promise<unknown>) => (sure === id
    ? <button className="btn bad" onClick={() => { setSure(null); void run(async () => { await f(); await load(); }); }}>{t.cloud.remove}</button>
    : <button className="ic" aria-label={`${t.cloud.remove}: ${name}`} title={t.cloud.remove} onClick={() => setSure(id)}>×</button>);
  const where = (p: Id | null) => p && o.tree.persons[p] && <Named id={p} />;
  return (
    <Dialog label={t.cloud.kin} onClose={closeLayer}>
      <div className="form"><header><h2>{t.cloud.kin}</h2><button className="ic" aria-label={t.form.close} onClick={closeLayer}>×</button></header>
        <div className="fb"><div className="wide">
          {!kin && !err && <p className="mu">{t.loading}</p>}
          {kin && <ul className="kins">
            {kin.members.map((m) => <li key={m.id}><div><b>{m.name}</b><small>{[m.me && t.you, m.role === 'owner' && t.cloud.owner].filter(Boolean).join(', ')} {!m.me && where(m.person)}</small></div>{owner && !m.me && x(m.id, m.name, () => removeMember(o.slot, m.id))}</li>)}
            {kin.invites.map((i) => <li key={i.id}><div><span>{i.label || t.cloud.guest}</span><small>{t.cloud.waiting}</small></div>{x(i.id, i.label || t.cloud.guest, () => revokeInvite(o.slot, i.id))}</li>)}
          </ul>}
          {owner && <div className="acts col"><button className="btn pri" onClick={() => openLayer({ d: 'invite' })}>{t.cloud.invite}</button></div>}
          {err && <p className="warn" role="alert">{err}</p>}
        </div></div></div>
    </Dialog>
  );
}
/** Кого запросити → посилання саме для цієї людини. */
export function InviteDialog() {
  const { o } = useCtx();
  const [taken, setTaken] = useState<Id[] | null>(null), [link, setLink] = useState<{ url: string; name: string } | null>(null), [copied, setCopied] = useState(false);
  const { busy, err, run } = useBusy();
  useEffect(() => { void run(async () => { const k = await kinOf(o.slot); setTaken([...k.members, ...k.invites].flatMap((m) => m.person ?? [])); }); }, []);
  const make = (id: Id | null) => run(async () => { const name = id ? named(face(o.ix, id).name) : ''; setLink({ url: await invite(o.slot, id, name), name }); });
  const send = async () => {
    try { await navigator.share({ title: t.app, text: t.cloud.letter(ownName(o.tree.title)), url: link!.url }); } catch (e) { if ((e as Error).name !== 'AbortError') await take(); }
  };
  const take = async () => { if (await copy(link!.url)) setCopied(true); else document.querySelector<HTMLInputElement>('.link input')?.select(); };
  // Системне вікно «Надіслати» може й підвести, тож скопіювати можна завжди
  return (
    <Dialog label={t.cloud.invite} onClose={closeLayer}>
      <div className="form"><header><h2>{link?.name || t.cloud.invite}</h2><button className="ic" aria-label={t.form.close} onClick={closeLayer}>×</button></header>
        <div className="fb"><div className="wide who1">
          {link ? <>
            <div className="pw link"><label className="f">{t.cloud.link}<input type="text" readOnly value={link.url} onFocus={(e) => e.target.select()} /></label>
              <button className={`ic${copied ? ' ok' : ''}`} aria-label={copied ? t.cloud.copied : t.cloud.copy} title={copied ? t.cloud.copied : t.cloud.copy} onClick={() => void take()}><Icon name={copied ? 'done' : 'copy'} /></button>
              <span className="mu" role="status">{copied && t.cloud.copied}</span></div>
            {!!navigator.share && <button className="btn pri" onClick={() => void send()}>{t.cloud.send}</button>}
            <p className="mu">{t.cloud.once}</p>
          </> : taken && <ul>
            {readers(o.ix, o.kin, 14).filter((id) => id !== o.tree.me && !taken.includes(id)).map((id) => <li key={id}><Guest id={id} busy={busy} onPick={() => void make(id)} /></li>)}
            <li><button className="btn" aria-disabled={busy} onClick={() => void make(null)}>{t.cloud.other}</button></li>
          </ul>}
          {!taken && !err && <p className="mu">{t.loading}</p>}
          {err && <p className="warn" role="alert">{err}</p>}
        </div></div></div>
    </Dialog>
  );
}
function Guest({ id, busy, onPick }: { id: Id; busy: boolean; onPick: () => void }) {
  const f = useFace(id);
  return <button className="btn" aria-disabled={busy} onClick={onPick}><span><FullName f={f} /></span><small>{lifeYears(f)}</small></button>;
}
