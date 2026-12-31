import { createContext, useContext, useEffect, useRef, useState } from 'react';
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
import { Button } from './parts';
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
  if (url === '') return <span className="nopic">{t.mats.failed}{again && <Button onClick={() => setN(n + 1)}>{t.mats.again}</Button>}</span>;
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

export function useWide(q = '(min-width: 700px)') {
  const [w, set] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]);
  return w;
}
