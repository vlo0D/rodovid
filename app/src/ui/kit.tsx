import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ChangeSet } from '../core/changes';
import { ConflictError } from '../core/changes';
import { sortKey } from '../core/dates';
import { bornAs, face, fullName, partnerIn, unions, type Face, type Index, pendingItems } from '../core/tree';
import { linked, nameCase } from '../core/text';
import type { Claim, FuzzyDate, Id, Material, Name, Status, Union } from '../core/types';
import { actText, bare, capital, dateText, kinWords, stock, t } from '../i18n';
import { isLocal } from '../data/repository';
import { store, type Open } from '../data/store';
import type { TreeUi } from './tree-ui';
import { SampleScan } from './SampleScan';

export interface Ctx { o: Open; ui: TreeUi; say: (msg: string, undo?: boolean) => void }
export const Shared = createContext<Ctx>(null as never);
export const useCtx = () => useContext(Shared);

/** Де почато кожну зміну: там дерево має стояти й тоді, коли її повертають. */
const anchors = new Map<Id, Id>();
function anchorOf(o: Open, cs?: ChangeSet): Id | undefined {
  if (!cs) return;
  const known = anchors.get(cs.id);
  if (known && o.tree.persons[known]) return known;
  // Після перезавантаження: найближчий родич, який був до зміни й лишиться після неї
  const moved = new Set(cs.ops.filter((x) => x.table === 'persons' && !(x.before && x.after)).map((x) => x.id));
  const near = cs.ops.flatMap((x) => { const r = (x.after ?? x.before) as { child?: Id; parent?: Id | null; subject?: Id; partners?: Id[] }; return [r.subject, r.child, r.parent, ...(r.partners ?? [])]; });
  const id = near.find((x) => x && o.tree.persons[x] && !moved.has(x));
  return id ? o.at.place.get(id)?.host : undefined;
}
/** Повертає вибір клавіатури туди, де людина працювала, якщо кнопки вже немає. */
export function refocus(id?: Id) {
  requestAnimationFrame(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    (id ? document.querySelector<HTMLElement>(`.body main [data-p="${CSS.escape(id)}"]`) : document.querySelector<HTMLElement>('.panel .new'))?.focus({ preventScroll: true });
  });
}
/** Застосовує зміну, тримаючи на місці картку, з якої почато дію. */
export function useAct() {
  const { o, ui, say } = useCtx();
  return {
    commit(cs: ChangeSet, anchor?: Id) {
      // Нічого не змінилося: «Скасувати» зачепило б попередню, чужу дію
      if (!cs.ops.length) return say(t.done.same);
      if (anchor) anchors.set(cs.id, anchor);
      ui.hold(anchor); store.commit(cs); say(actText(cs.label), true);
    },
    undo() {
      ui.hold(anchorOf(o, o.undo.at(-1)));
      try { const cs = store.undo(); if (cs) say(t.done.undone(actText(cs.label))); } catch (e) { if (e instanceof ConflictError) say(t.done.conflict); else throw e; }
    },
    redo() {
      ui.hold(anchorOf(o, o.redo.at(-1)));
      try { const cs = store.redo(); if (cs) say(t.done.redone(actText(cs.label)), true); } catch (e) { if (e instanceof ConflictError) say(t.done.conflict); else throw e; }
    },
  };
}

// ---------- слова про людину ----------
export const given = (n: Name) => [n.given, n.patronymic].filter(Boolean).join(' ');
export const named = (n: Name) => fullName(n) || t.noName;
export const short = (n: Name) => n.given?.split(' ')[0] || n.surname || t.noName;
export const when = (c?: Claim) => dateText(c?.date) || undefined;
/** «Із ваших слів» — правда лише у своєму дереві: у спільному читають інші, а хто додав людину, каже окремий рядок. */
export const sourceOf = (c: Claim) => { const s = stock(c.origin); return s === t.panel.byYou && !isLocal(store.get().open?.slot ?? 'own') ? '' : s; };
/** Дата як у документі: старий календар називаємо, щоб день не здавався помилкою. */
export const dated = (c?: { date?: FuzzyDate }) => c?.date && `${dateText(c.date)}${c.date.calendar === 'julian' ? ` ${t.julian}` : ''}`;
export function life(f: Face): string {
  const b = when(f.birth), d = when(f.death), gone = !d && f.person.living === false ? t.dead[f.person.sex] : '';
  // Два тире поспіль не прочитати: «1900–1910 – після 1945»
  if (b && d) return /[–а-яіїє]/i.test(`${f.birth!.date!.text}${f.death!.date!.text}`.replace(/бл\./g, '')) ? `${t.born} ${b}, ${t.died} ${d}` : `${b} – ${d}`;
  if (b) return `${t.born} ${b}${gone && `, ${gone}`}`;
  return d ? `${t.died} ${d}` : gone ? `${gone}, ${t.noDates}` : t.noDates;
}
/** Коротко для картки й списків: самі роки. День, місяць і місце є в панелі. */
export function lifeYears(f: Face): string {
  const only = (c?: Claim) => c?.date && dateText({ ...c.date, text: c.date.from || c.date.to ? c.date.text.replace(/(\d\d\.){1,2}(?=\d{4})/g, '') : c.date.text });
  const b = only(f.birth), d = only(f.death), gone = f.person.living === false;
  if (b && d) return `${b} – ${d}`;
  return b ? (gone ? `${b} – ?` : b) : d ? `${t.died} ${d}` : '';
}
export function useKin() {
  const { o } = useCtx();
  const say = kinWords((id) => o.tree.persons[id]?.sex ?? 'u');
  return (id: Id) => { const p = o.kin.place.get(id); return p ? capital(say(p.kin)) : ''; };
}
/** Чий родич у родовому відмінку, без сторони: «мама діда». */
export function useWhose() {
  const { o } = useCtx();
  const say = kinWords((id) => o.tree.persons[id]?.sex ?? 'u', 1);
  return (id: Id) => { const p = o.kin.place.get(id); return !p || p.kin.type === 'none' ? '' : bare(say(p.kin)); };
}
/** «+ Ваша мама», «+ Мама діда»: дві однакові кнопки поруч плутали б, чия це мама. */
export function useGhost() {
  const { o } = useCtx(), whose = useWhose();
  return (g: { kind: 'father' | 'mother' | 'parent'; of: Id }) => (g.of === o.tree.me ? t.tree.yours[g.kind] : t.tree.of(g.kind, whose(g.of)));
}
/** Шлюби в порядку дат і їхні назви: «Другий шлюб» лише коли їх справді кілька. */
export function unionTitle(ix: Index, id: Id, u: Union): string {
  const all = unions(ix, id).filter((x) => partnerIn(x, id));
  const i = all.findIndex((x) => x.id === u.id);
  const mate = partnerIn(u, id);
  if (all.length > 1 && i >= 0) return t.family.nth[i] ?? t.family.nthAny;
  if (!mate) return t.family.kidsOne;
  const s = ix.tree.persons[mate]?.sex;
  return s === 'm' ? t.family.husband : s === 'f' ? t.family.wife : t.family.partner;
}
export const matType = (m: Material) => [t.mats.types[m.type], dateText(m.date) || m.year].filter(Boolean).join(', ');
/**
 * Велика літера в іменах, щойно вийшли з поля: поки набирають, поле не чіпаємо, бо клавіатури Android тоді двоять літери.
 * Після збереження (done) пізній вихід із поля вже нічого не пише: інакше він повернув би чернетку або старе ім'я в нову форму.
 */
export function useNameCase() {
  const quiet = useRef(false);
  return {
    typed: () => { quiet.current = false; },
    done: () => { quiet.current = true; },
    left: (s: string, put: (s: string) => void) => { const n = nameCase(s); if (n !== s && !quiet.current) put(n); },
  };
}
/** Зберегти файл на пристрій. */
export function saveAs(b: Blob, name: string) {
  const url = URL.createObjectURL(b), l = document.createElement('a');
  l.href = url; l.download = name.replace(/[\\/:*?"<>|\s]+/g, ' ').trim(); l.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
export const byDate = (a: Material, b: Material) => (a.year ?? 9999) - (b.year ?? 9999) || (a.id < b.id ? -1 : 1);
export { sortKey };

/** «Зі слів родини» — звичайний стан, його не позначаємо. Галочка каже «є документ», решта потребує слова. */
export function Mark({ status }: { status: Status }) {
  if (status === 'family') return null;
  return status === 'confirmed' ? <span className="mk" role="img" aria-label={t.status.confirmed} title={t.statusWhy.confirmed}>{t.mark.confirmed}</span> : <Proof status={status} />;
}
export function Proof({ status }: { status: Status }) {
  return <span className="proof" title={t.statusWhy[status]}><span className={`mk ${status}`} aria-hidden="true">{t.mark[status]}</span>{t.status[status]}</span>;
}
/** Картка, що лише тримає місце: про людину не відомо нічого, навіть імені. */
export const hollow = (ix: Index, id: Id) => !ix.claims.get(id)?.some((c) => c.kind === 'name');
export function FullName({ f }: { f: Face }) {
  const g = given(f.name);
  if (!f.name.surname && !g) return <i>{t.noName}</i>;
  return <>{f.name.surname}{bornAs(f) && <i> ({bornAs(f)})</i>}{g && ` ${g}`}</>;
}
/** Текст, у якому адреси можна натиснути. */
export const Linked = ({ text }: { text: string }) => <>{linked(text).map((p, i) => (p.url ? <a key={i} href={p.url} target="_blank" rel="noopener noreferrer">{p.text}</a> : p.text))}</>;
export const useFace = (id: Id) => face(useCtx().o.ix, id);

const ICONS = {
  share: 'M18 2.5a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5M6 9.25a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5M18 16a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5M8.4 10.65l7.2-4M8.4 13.35l7.2 4',
  out: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11', redo: 'm15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13', edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', done: 'm5 12 5 5L20 7',
  bin: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5', scheme: 'M3 9.5h6v5H3zM15 3.5h6v5h-6zM15 15.5h6v5h-6zM9 12h3M15 6h-3v12h3', list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', gens: 'm5 17 5-5-5-5M13 17l5-5-5-5', fit: 'M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5',
  sibs: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75', down: 'm6 9 6 6 6-6', up: 'm6 15 6-6 6 6', family: 'M2.5 3.5h11v6h-11zM8 3.5v6M8 9.5v4M4.5 18v-4.5h14V18M2.5 18h5v3.5h-5zM16 18h5v3.5h-5z', eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6', shut: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M4 20 20 4', me: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8', more: 'M5 12h.01M12 12h.01M19 12h.01',
};
export const Icon = ({ name }: { name: keyof typeof ICONS }) => <svg className="i" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d={ICONS[name]} /></svg>;

// ---------- картинки ----------
const urls = new Map<string, string>();
/** undefined — ще вантажиться, null — файла немає, '' — не завантажився, бо зник зв'язок. n — котра це спроба. */
export function useFile(key?: string, n = 0): string | null | undefined {
  const [url, set] = useState<string | null | undefined>(key ? urls.get(key) : null);
  useEffect(() => {
    if (!key) return set(null);
    const have = urls.get(key);
    if (have) return set(have);
    let live = true, wait = 0;
    set(undefined);
    // Телефон губить зв'язок на мить частіше, ніж надовго: спершу пробуємо ще раз самі
    const load = (left: number) => store.repo.getFile(key, store.state.open?.slot).then((b) => { const u = b ? URL.createObjectURL(b) : null; if (u) urls.set(key, u); if (live) set(u); }, () => { if (!live) return; if (left) wait = window.setTimeout(() => load(left - 1), 1200); else set(''); });
    void load(1);
    return () => { live = false; clearTimeout(wait); };
  }, [key, n]);
  return url;
}
/** wait — ще далеко від екрана, вантажити рано; again — дати кнопку «Спробувати ще раз». */
export function Picture({ m, region, crop, wait, again }: { m: Material; region?: { x: number; y: number; w: number; h: number }; crop?: boolean; wait?: boolean; again?: boolean }) {
  const [n, setN] = useState(0);
  const url = useFile(m.file?.kind === 'stored' && !wait ? m.file.key : undefined, n);
  if (m.file?.kind === 'sample') return <SampleScan name={m.file.name} region={region} crop={crop} />;
  if (wait) return null;
  if (m.file && url === undefined) return <span className="nopic">{t.mats.loading}</span>;
  if (url === '') return <span className="nopic">{t.mats.failed}{again && <button className="btn" onClick={() => setN(n + 1)}>{t.mats.again}</button>}</span>;
  return url ? <img src={url} alt={m.title} /> : <span className="nopic">{m.file ? t.mats.gone : t.mats.noScan}</span>;
}
/** Про кого запис: поки його не звірено, людей називає пропозиція. */
export function aboutWhom(o: Open, m: Material): Id[] {
  const asked = Object.values(o.tree.proposals).filter((p) => p.material === m.id).flatMap((p) => p.items.filter((i) => i.state !== 'rejected').map((i) => i.person));
  return [...new Set([...m.people, ...asked])].filter((p) => o.tree.persons[p]);
}
/** Запис звірено, коли людина вирішила щодо кожного факту з нього. */
export function isChecked(o: Open, m: Material): boolean {
  const p = Object.values(o.tree.proposals).filter((x) => x.material === m.id);
  return m.checked || (p.length > 0 && p.every((x) => !pendingItems(x)));
}
export function Tile({ m, onOpen }: { m: Material; onOpen: () => void }) {
  const { o } = useCtx();
  const who = aboutWhom(o, m).map((p) => short(face(o.ix, p).name));
  // Сотня сканів одразу забила б телефону зв'язок: вантажимо ті, до яких догортали
  const ref = useRef<HTMLButtonElement>(null), [near, setNear] = useState(m.file?.kind !== 'stored');
  useEffect(() => {
    if (near) return;
    const w = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setNear(true); }, { rootMargin: '400px' });
    w.observe(ref.current!);
    return () => w.disconnect();
  }, [near]);
  return (
    <button className="tile" ref={ref} onClick={onOpen}>
      <span className="thumb"><Picture m={m} wait={!near} /></span>
      <span className="ty">{matType(m)}{m.file?.kind === 'stored' && m.file.doc && ' · PDF'}</span>
      <span className="nm">{m.title}</span>
      <span className="ot">{[who.slice(0, 3).join(', ') + (who.length > 3 ? ` +${who.length - 3}` : ''), !isChecked(o, m) && t.mats.unchecked].filter(Boolean).join(' · ')}</span>
    </button>
  );
}

// ---------- діалог ----------
export function Dialog({ label, onClose, children, className }: { label: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!, from = document.activeElement as HTMLElement | null;
    if (!d.open) d.showModal();
    // На телефоні клавіатура закрила б форму, тож поле вибираємо лише там, де є миша
    if (matchMedia('(hover: hover)').matches) d.querySelector<HTMLElement>('[data-first]')?.focus();
    return () => { if (d.open) d.close(); if (from?.isConnected && from !== document.body) from.focus({ preventScroll: true }); else refocus(); };
  }, []);
  return (
    <dialog ref={ref} aria-label={label} className={className} onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose(); } }}
      onPointerDown={(e) => { if (e.target === ref.current) onClose(); }}>
      {children}
    </dialog>
  );
}
export function useWide(q = '(min-width: 700px)') {
  const [w, set] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]);
  return w;
}
