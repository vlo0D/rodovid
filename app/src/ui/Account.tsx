import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { nameCase } from '../core/text';
import type { Tree } from '../core/types';
import { CloudError, createTree, hasCloud, hasGoogle, myTrees, onUser, signIn, signOut, signUp, viaGoogle, type Shelf, type User } from '../data/cloud';
import { readFile } from '../data/file';
import { came as back, inApp } from '../data/google';
import { MemoryRepository } from '../data/repository';
import { BadTree, readTree } from '../data/schema';
import { store, useStore } from '../data/store';
import { stock, t } from '../i18n';
import { Icon } from './kit';
import { go, openLayer, swap } from './route';

// ---------- хто ввійшов ----------
/** undefined — ще з'ясовуємо. */
let user: User | null | undefined = hasCloud ? undefined : null;
const subs = new Set<() => void>();
const setUser = (u: User | null) => { if (user?.id === u?.id && user !== undefined) return; user = u; subs.forEach((f) => f()); };
if (hasCloud) onUser(setUser).catch(() => setUser(null));
export const useUser = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => user);

export const said = (e: unknown) => t.cloud.errors[e instanceof CloudError ? e.code : 'net'];
export const copy = (s: string) => navigator.clipboard?.writeText(s).then(() => true, () => false) ?? Promise.resolve(false);
/** Дія, що чекає на сервер: одна за раз, з помилкою словами. */
export function useBusy() {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const run = async (f: () => Promise<unknown>, word: (e: unknown) => string = said) => {
    if (busy) return;
    setBusy(true); setErr('');
    try { await f(); } catch (e) { setErr(word(e)); } finally { setBusy(false); }
  };
  return { busy, err, setErr, run };
}

const G = () => <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>;
/** Вхід і новий обліковий запис в одній формі. guest — за посиланням від рідних: Google першим, бо лише він доводить пошту. children — ще посилання в останній рядок. */
export function Enter({ guest = false, title, children }: { guest?: boolean; title?: string; children?: ReactNode }) {
  const [up, setUp] = useState(guest), [v, setV] = useState({ name: '', email: '', password: '' });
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
  const goo = google && <button type="button" className="btn goo" aria-disabled={busy} onClick={() => void byGoogle()}><G />{t.cloud.google}</button>;
  return (
    <form className="enter" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
      {title && <p className="lead">{title}</p>}
      {guest && goo && <><div className="big">{goo}</div><p className="mu or">{t.cloud.or}</p></>}
      {up && <label className="f">{t.cloud.name}<input type="text" autoComplete="name" autoCapitalize="words" {...f('name')} onBlur={() => { const name = nameCase(v.name); if (name !== v.name) setV({ ...v, name }); }} /></label>}
      <label className="f">{t.cloud.email}<input type="email" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} {...f('email')} /></label>
      <div className="pw"><label className="f">{t.cloud.password}<input type={see ? 'text' : 'password'} autoComplete={up ? 'new-password' : 'current-password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} {...f('password')} /></label>
        <button type="button" className="ic" aria-label={see ? t.cloud.hide : t.cloud.show} title={see ? t.cloud.hide : t.cloud.show} onMouseDown={(e) => e.preventDefault()} onClick={() => setSee(!see)}><Icon name={see ? 'shut' : 'eye'} /></button></div>
      {err && <p className="warn" role="alert">{err}</p>}
      <div className="big"><button className="btn pri" aria-disabled={busy}>{busy ? t.loading : up ? t.cloud.create : t.cloud.enter}</button>{!guest && goo}</div>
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
