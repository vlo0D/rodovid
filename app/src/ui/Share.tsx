import { useEffect, useRef, useState } from 'react';
import { addGuests, admit, dropGuest, isLive, kinOf, knock, linkUrl, removeMember, setLink, setRole, setShare, signOut, type Kin, type Knock, type Right } from '../data/cloud';
import { face } from '../core/tree';
import { store, useStore } from '../data/store';
import { ownName, t } from '../i18n';
import { copy, Enter, said, useBusy, useUser } from './Account';
import { named, useCtx, useKin } from './kit';
import { Actions, Alert, Button, Confirm, Hint, IconButton, More, Row, Rows, Select, TextField, Window } from './parts';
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
  const why = { new: t.cloud.closedTo, waiting: t.cloud.sent, refused: t.cloud.refused, mixed: t.cloud.mixed, off: t.cloud.off };
  return (
    <div>
      <p className="brand">{t.app}</p>
      <h1>{t.start.title}</h1>
      {who === null && live !== undefined ? <Enter guest={live} title={live ? t.cloud.enterTo : t.cloud.offOut} />
        : who && state && state !== 'in' ? <>
          <p role="status">{why[state]}</p>
          {state !== 'waiting' && <Actions col>{state === 'new' ? <Button kind="main" busy={busy} onClick={() => void run(async () => got(await knock(token, true)))}>{t.cloud.ask}</Button> : <Button onClick={() => go({ view: 'tree' })}>{t.nav.home}</Button>}</Actions>}
          <Hint>{who.name}, {who.email} · <Button kind="text" onClick={() => void signOut()}>{t.cloud.leave}</Button></Hint>
        </> : err ? <Actions col><Button kind="main" onClick={() => location.reload()}>{t.bar.retry}</Button></Actions> : <Hint>{t.loading}</Hint>}
      {err && <Alert>{err}</Alert>}
    </div>
  );
}

/** «Поділитися»: хто просить, посилання, пошти, хто має доступ. Хто не дає доступу, той бачить лише людей. */
export function ShareDialog() {
  const { o } = useCtx(), s = useStore(), words = useKin(), { host, own } = o.can;
  const [kin, setKin] = useState<Kin | null>(null), [sure, setSure] = useState(''), [copied, setCopied] = useState(false), [mail, setMail] = useState(''), [added, setAdded] = useState(false), [err, setErr] = useState('');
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

  const url = kin?.link ? linkUrl(kin.link) : '', field = useRef<HTMLInputElement>(null);
  const take = async () => { if (await copy(url)) setCopied(true); else field.current?.select(); };
  // Системне вікно «Надіслати» може й підвести, тож скопіювати можна завжди
  const send = async () => { try { await navigator.share({ title: t.app, text: t.cloud.letter(ownName(o.tree.title)), url }); } catch (e) { if ((e as Error).name !== 'AbortError') await take(); } };
  const add = () => {
    const all = mail.split(/[\s,;]+/).filter(Boolean), bad = all.find((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    if (bad || !all.length) return setErr(bad ? `${t.cloud.errors.email} ${bad}` : t.cloud.errors.email);
    act(async () => { await addGuests(o.slot, all); setMail(''); setAdded(true); });
  };
  const answer = (id: string, yes: boolean) => act(() => admit(o.slot, id, yes), (k) => ({ ...k, asks: k.asks.filter((a) => a.id !== id) }));
  const rule = (r: Partial<Pick<Kin, 'door' | 'fresh'>>) => { const n = { door: kin!.door, fresh: kin!.fresh, ...r }; act(() => setShare(o.slot, n.door, n.fresh), (k) => ({ ...k, ...n })); };
  const link = (on: boolean) => { setCopied(false); act(() => setLink(o.slot, on)); };
  /** Право людини; у тому ж списку доступ і забирають. Хто не власник, той може лише забрати пошту, яку додав сам. */
  const right = (id: string, name: string, v: Right, mine: boolean) => (own || mine
    ? <Select label={`${t.cloud.right}: ${name}`} value={v} options={[...(own ? (['editor', 'viewer'] as const) : [v]).map((r) => [r, t.cloud.roles[r]] as const), ['out', t.cloud.remove] as const]}
      onChange={(r) => (r === 'out' ? setSure(id) : act(() => setRole(o.slot, id, r), (k) => ({ ...k, members: k.members.map((m) => (m.id === id ? { ...m, role: r } : m)), guests: k.guests.map((g) => (g.email === id ? { ...g, role: r } : g)) })))} />
    : t.cloud.roles[v]);
  const out = (id: string, name: string, f: () => Promise<unknown>) => sure === id && <Confirm text={t.cloud.removeSure(name)} yes={t.cloud.remove} onNo={() => setSure('')}
    onYes={() => act(f, (k) => ({ ...k, members: k.members.filter((m) => m.id !== id), guests: k.guests.filter((g) => g.email !== id) }))} />;
  /** Ким людина доводиться: коротше й зрозуміліше за друге ім'я. */
  const whose = (m: Kin['members'][number]) => (m.me ? t.you : m.person && o.tree.persons[m.person] ? words(m.person) || named(face(o.ix, m.person).name) : '');
  return (
    <Window title={host ? t.cloud.shareTree : t.cloud.who} onClose={closeLayer}>
      {!kin && !err && <Hint>{t.loading}</Hint>}
      {kin?.host && kin.asks.length > 0 && <section>
        <Rows label={t.cloud.asking(kin.asks.length)}>{kin.asks.map((a) => <Row key={a.id} title={a.name} sub={`${a.email}${a.sure ? '' : `, ${t.cloud.unsure}`}`} end={<>
          <Button kind="main" aria-label={`${t.cloud.admit}: ${a.name}`} onClick={() => answer(a.id, true)}>{t.cloud.admit}</Button>
          <Button aria-label={`${t.cloud.refuse}: ${a.name}`} onClick={() => answer(a.id, false)}>{t.cloud.refuse}</Button></>} />)}</Rows>
        <Hint>{t.cloud.living}</Hint>
      </section>}
      {kin?.host && (url
        ? <TextField ref={field} label={t.cloud.link} hint={<span role="status">{copied ? t.cloud.copied : t.cloud.linkWhy}</span>} readOnly value={url} onFocus={(e) => e.target.select()}
          inside={<IconButton icon={copied ? 'done' : 'copy'} label={copied ? t.cloud.copied : t.cloud.copy} onClick={() => void take()} />}
          beside={!!navigator.share && <Button kind={kin.asks.length ? 'soft' : 'main'} onClick={() => void send()}>{t.cloud.send}</Button>} />
        : <Rows><Row title={t.cloud.linkOff} end={own && <Button onClick={() => link(true)}>{t.cloud.linkOn}</Button>} /></Rows>)}
      {kin?.host && <form noValidate onSubmit={(e) => { e.preventDefault(); add(); }}>
        <TextField label={t.cloud.mail} hint={<span role="status">{added ? t.cloud.mailDone : t.cloud.mailWhy}</span>} inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={mail} onChange={(v) => { setErr(''); setAdded(false); setMail(v); }} beside={<Button type="submit">{t.cloud.add}</Button>} />
      </form>}
      {err && <Alert>{err}</Alert>}
      {kin && <section><Rows label={host && t.cloud.who}>
        {kin.members.map((m) => <Row key={m.id} title={m.name} sub={[whose(m), m.by && t.cloud.letBy(m.by)].filter(Boolean).join(' · ')} end={m.role === 'owner' ? t.cloud.roles.owner : right(m.id, m.name, m.role, false)}>{out(m.id, m.name, () => removeMember(o.slot, m.id))}</Row>)}
        {kin.guests.map((g) => <Row key={g.email} title={g.email} sub={t.cloud.notYet} end={right(g.email, g.email, g.role, g.mine)}>{out(g.email, g.email, () => dropGuest(o.slot, g.email))}</Row>)}
      </Rows></section>}
      {kin && own && <More title={t.cloud.rules}><Rows>
        <Row title={t.cloud.door} end={<Select label={t.cloud.door} value={kin.door} options={[['owner', t.cloud.doors.owner], ['editor', t.cloud.doors.editor]]} onChange={(door) => rule({ door })} />} />
        <Row title={t.cloud.newRight} end={<Select label={t.cloud.newRight} value={kin.fresh} options={[['editor', t.cloud.news.editor], ['viewer', t.cloud.news.viewer]]} onChange={(fresh) => rule({ fresh })} />} />
        {url && <Row title={t.cloud.link} end={sure !== 'link' && <Button kind="text" onClick={() => setSure('link')}>{t.cloud.linkStop}</Button>}>
          {sure === 'link' && <Confirm text={t.cloud.linkSure} yes={t.cloud.linkStop} onNo={() => setSure('')} onYes={() => link(false)} />}</Row>}
      </Rows></More>}
    </Window>
  );
}
