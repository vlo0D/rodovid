import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { addRelative, editPerson, LoopError, ParentsError, type Add, type PersonInput } from '../core/changes';
import { around, aroundNew, check } from '../core/checks';
import { digitsOnly, howOf, onlyHow, parseDate, precision, typeDate, understood, withHow, year, yearFrom, yearTo, type How } from '../core/dates';
import { bornAs, children, childrenOfUnion, face, homeUnion, mainClaim, mainParents, partnerIn, siblings, similar, unions } from '../core/tree';
import { nameCase, patronymicFrom, surnameFor } from '../core/text';
import type { FuzzyDate, Id, Sex, Status } from '../core/types';
import { act, dateText, t } from '../i18n';
import { Dialog, Icon, life, named, short, sourceOf, useAct, useCtx, useKin, useNameCase, useWhose } from './kit';
import { closeLayer, route } from './route';

interface Fields {
  sex: Sex | ''; given: string; patronymic: string; surname: string; maiden: string; birth: string; birthPlace: string; death: string; deathPlace: string;
  living: 'yes' | 'no' | 'unknown'; origin: string; note: string; status: Status; shared: string; adopt: boolean;
  /** Одне запитання «Звідки це відомо?» замість двох: і джерело, і певність. */ from: From;
}
type From = 'own' | 'told' | 'guess';
type Kind = Add['kind'] | 'edit';
/** Незакінчена форма переживає «Назад», випадковий дотик і перезавантаження (V-14). */
export const drafts = {
  get: <T,>(k: string): Partial<T> | undefined => { try { return JSON.parse(sessionStorage.getItem(`draft:${k}`) ?? 'null') ?? undefined; } catch { return undefined; } },
  set: (k: string, v: object) => { try { sessionStorage.setItem(`draft:${k}`, JSON.stringify(v)); } catch { /* без сховища чернетка просто не переживе закриття */ } },
  delete: (k: string) => { try { sessionStorage.removeItem(`draft:${k}`); } catch { /* так само */ } },
};

/**
 * Одне поле і для року, і для повної дати: крапки стають самі, на телефоні цифрова клавіатура. «Близько», «до», «після» — у списку праворуч.
 * exact — людина точно знає дату (свою), список не потрібен.
 */
export function DateField({ label, value, onChange, field, exact }: { label: string; value: string; onChange: (v: string) => void; field?: string; exact?: boolean }) {
  const d = parseDate(value), id = useId(), input = useRef<HTMLInputElement>(null);
  const [words, setWords] = useState(false), [calm, setCalm] = useState(true);
  // Поки набирають, недописана дата — не помилка: кажемо про неї, коли людина спинилася
  useEffect(() => { const x = setTimeout(() => setCalm(true), 700); return () => clearTimeout(x); }, [value]);
  const put = (v: string) => { setCalm(false); onChange(v); };
  const pick = (how: How | 'words') => {
    if (how === 'words') setWords(true); else { setWords(false); put(withHow(value, how, t.form.howWords)); }
    requestAnimationFrame(() => { const e = input.current; e?.focus(); e?.setSelectionRange(e.value.length, e.value.length); });
  };
  const note = d && (understood(d) ? spell(d, value.trim()) : calm && !onlyHow(value) && unread(value.trim()));
  return (
    <div className="f"><label htmlFor={id}>{label}</label>
      <span className="df">
        <input id={id} ref={input} type="text" inputMode={!words && digitsOnly(value, t.form.howWords) ? 'numeric' : 'text'} value={value} placeholder={t.form.dateHint} data-field={field} autoComplete="off" aria-describedby={note ? `${id}n` : undefined}
          onChange={(e) => { const v = e.target.value; put(e.target.selectionStart === v.length ? typeDate(value, v, t.form.howWords) : v); }} onBlur={() => { if (onlyHow(value)) onChange(''); }} />
        {!exact && <span className="how"><Icon name="down" /><select aria-label={t.form.how} title={t.form.how} value={howOf(value)} onChange={(e) => pick(e.target.value as How | 'words')}>
          {(['exact', 'about', 'before', 'after', 'between'] as const).map((k) => <option key={k} value={k}>{t.form.hows[k]}</option>)}
          {matchMedia('(pointer:coarse)').matches && <option value="words">{t.form.hows.words}</option>}
        </select></span>}
      </span>
      {note && <small id={`${id}n`}>{note}</small>}
    </div>
  );
}
/** Чому не прочитали: рік двома цифрами, неможливий день чи місяць, або просто слова. */
function unread(s: string): string {
  const two = /^(\d{1,2}[./-]\d{1,2}[./-])(\d\d)$/.exec(s);
  if (two) return t.form.fullYear(`${two[1]}19${two[2]}`);
  return /^(?:\d{1,2}[./-]){1,2}\d{4}$/.test(s) ? t.form.noSuch : t.form.asIs;
}
/** Кажемо лише те, чого не видно з набраного: які роки ховаються за «близько» або як прочитали місяць словом. */
function spell(d: FuzzyDate, typed: string): string {
  const a = yearFrom(d), b = yearTo(d);
  if (precision(d) !== 'loose') return dateText(d) === typed.replace(/(?<!\d)\d(?=\.)/g, '0$&') ? '' : t.form.understood(dateText(d));
  if (a === undefined || b === undefined) return a !== undefined ? t.form.after(String(a)) : t.form.before(String(b));
  return howOf(typed) === 'between' ? '' : t.form.range(String(a), String(b));
}
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T | ''; options: [T, string][]; onChange: (v: T) => void }) {
  const name = useMemo(() => `c${Math.random().toString(36).slice(2)}`, []);
  return (
    <fieldset className="choice"><legend>{label}</legend><div>
      {options.map(([v, l]) => <label key={v}><input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} /><span>{l}</span></label>)}
    </div></fieldset>
  );
}

export function PersonForm({ kind, of, union }: { kind: Kind; of: Id; union?: Id }) {
  const { o, ui } = useCtx();
  const { commit } = useAct(), whose = useWhose(), place = useKin();
  const { ix } = o, key = route().d!;
  const base = face(ix, of);
  const parents = mainParents(ix, of).map((l) => l.parent!);
  const dad = parents.find((p) => o.tree.persons[p]!.sex === 'm');
  const father = (() => {
    if (kind === 'sibling') return dad;
    if (kind === 'child') return union ? o.tree.unions[union]!.partners.find((p) => o.tree.persons[p]!.sex === 'm') : base.person.sex === 'm' ? of : undefined;
    return undefined;
  })();
  const mother = kind !== 'child' ? undefined : union ? o.tree.unions[union]!.partners.find((p) => o.tree.persons[p]!.sex === 'f') : base.person.sex === 'f' ? of : undefined;
  /** shared: спільний лише один із батьків. Якщо це не батько, його прізвища й імені не підставляємо. */
  const guess = (sex: Sex | '', shared = ''): Pick<Fields, 'surname' | 'patronymic' | 'maiden'> => {
    const s: Sex = sex || 'u';
    if (shared && shared !== father) return { surname: '', patronymic: '', maiden: '' };
    if (kind === 'father') return { surname: base.maiden && base.person.sex === 'f' ? surnameFor(base.maiden, 'm') : base.name.surname && base.person.sex !== 'f' ? surnameFor(base.name.surname, 'm') : base.name.surname && !unions(ix, of).length ? surnameFor(base.name.surname, 'm') : '', patronymic: '', maiden: '' };
    if (kind === 'sibling' || kind === 'child') {
      // Татового прізвища немає — беремо прізвище брата чи сестри або мамине, якщо воно в неї не лише дівоче
      const from = (father && face(ix, father).name.surname) || (kind === 'sibling' ? base.maiden ?? base.name.surname : mother && mainClaim(ix, mother, 'name')?.name?.surname);
      const p = father ? patronymicFrom(face(ix, father).name.given ?? '', s) : '';
      // Прізвище від батьків для жінки — дівоче: після шлюбу воно могло змінитися
      const own = from && s !== 'u' ? surnameFor(from, s) : '';
      return { surname: s === 'f' ? '' : own, patronymic: p, maiden: s === 'f' ? own : '' };
    }
    // Дружина здебільшого бере прізвище чоловіка. Навпаки — лише коли знаємо, що її прізвище не дівоче і чоловіка в неї ще немає
    const partner = kind === 'spouse' ? base : kind === 'mother' && dad ? face(ix, dad) : undefined;
    const his = s === 'f' && partner?.person.sex === 'm' ? partner.name.surname
      : s === 'm' && partner?.person.sex === 'f' && bornAs(partner) && !unions(ix, of).some((u) => partnerIn(u, of)) ? partner.name.surname : undefined;
    return { surname: his ? surnameFor(his, s) : '', patronymic: '', maiden: '' };
  };
  const blank = (): Fields => {
    const sex: Fields['sex'] = kind === 'father' ? 'm' : kind === 'mother' ? 'f' : kind === 'spouse' ? (base.person.sex === 'm' ? 'f' : base.person.sex === 'f' ? 'm' : '') : '';
    return { sex, given: '', birth: '', birthPlace: '', death: '', deathPlace: '', living: 'unknown', origin: '', note: '', status: 'family', shared: '', adopt: true, from: 'own', ...guess(sex) };
  };
  const filled = (): Fields => {
    const note = mainClaim(ix, of, 'note'), n = mainClaim(ix, of, 'name'), said = n ? sourceOf(n) : '', origin = said === t.panel.byYou || said === t.panel.told ? '' : said;
    return {
      sex: base.person.sex, given: base.name.given ?? '', patronymic: base.name.patronymic ?? '', surname: n?.name?.surname ?? '', maiden: base.maiden ?? '', birth: dateText(base.birth?.date), birthPlace: base.birth?.place ?? '',
      death: dateText(base.death?.date), deathPlace: base.death?.place ?? '', living: base.person.living === true ? 'yes' : base.person.living === false || base.death ? 'no' : 'unknown', origin, note: note?.text ?? '', status: base.status, shared: '', adopt: false,
      from: base.status === 'hypothesis' ? 'guess' : said && said !== t.panel.byYou ? 'told' : 'own',
    };
  };
  // У чернетці лише те, що людина ввела сама: решту беремо з дерева, бо воно могло змінитися
  const mine = useRef<Partial<Fields>>(drafts.get<Fields>(key) ?? {});
  const [v, setV] = useState<Fields>(() => { const b = kind === 'edit' ? filled() : blank(), m = mine.current; return { ...b, ...(kind !== 'edit' && guess(m.sex ?? b.sex, m.shared)), ...m }; });
  const [err, setErr] = useState('');
  const [last, setLast] = useState('');
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const e = wanted.current && document.querySelector<HTMLElement>(`dialog [data-field="${wanted.current}"]`);
    wanted.current = null;
    if (!e) return;
    const more = e.closest('details');
    if (more) more.open = true;
    e.focus();
  }, []);
  /** Схожа людина вже є: перед збереженням перепитуємо. Змінили хоч щось у формі — питання починається спочатку. */
  const [ask, setAsk] = useState<'' | 'one' | 'more'>(''), asked = useRef(0), question = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ask) question.current?.focus(); }, [ask]);
  const set = (p: Partial<Fields>, tidy = false) => {
    if (!tidy) setAsk('');
    if ((p.death || p.deathPlace) && v.living !== 'no') p = { ...p, living: 'no' };
    mine.current = { ...mine.current, ...p };
    drafts.set(key, mine.current);
    const n = { ...v, ...p };
    if ((p.sex !== undefined || p.shared !== undefined) && kind !== 'edit') { const g = guess(n.sex, n.shared); for (const k of ['surname', 'patronymic', 'maiden'] as const) if (mine.current[k] === undefined) n[k] = g[k]; }
    setV(n);
  };
  const names = useNameCase();
  const name = (k: 'surname' | 'patronymic' | 'given' | 'maiden') => ({
    type: 'text', value: v[k], autoComplete: 'off', autoCapitalize: 'words',
    onChange: (e: { target: { value: string } }) => { names.typed(); setErr(''); set({ [k]: e.target.value }); }, onBlur: () => names.left(v[k], (s) => set({ [k]: s }, true)),
  });

  // Дату, якої не чіпали, не перечитуємо: у ній можуть бути точніші межі, ніж у написі
  const read = (s: string, was?: FuzzyDate) => (kind === 'edit' && was && s === dateText(was) ? was : parseDate(s));
  const birth = read(v.birth, base.birth?.date), death = v.living === 'yes' ? null : read(v.death, base.death?.date);
  const warns = check(ix, { birth, death, living: v.living === 'yes' }, kind === 'edit' ? around(ix, of) : aroundNew(ix, kind, of, union));
  const beside = kind === 'child' ? children(ix, of) : kind === 'sibling' ? siblings(ix, of).map((s) => s.id) : kind === 'spouse' ? unions(ix, of).flatMap((u) => partnerIn(u, of) ?? []) : [];
  const alike = kind === 'edit' ? [] : similar(ix, { surname: v.surname, maiden: v.maiden, given: v.given, patronymic: v.patronymic }, year(birth ?? undefined), beside).filter((x) => x !== of).slice(0, 3);

  // Брат чи сестра: кілька шлюбів у когось із батьків — питаємо, від якого
  const home = kind === 'sibling' ? homeUnion(ix, of) : undefined;
  const many = kind === 'sibling' && parents.some((p) => unions(ix, p).length > 1) || (kind === 'sibling' && parents.length === 2);
  const lone = kind === 'spouse' ? unions(ix, of).find((u) => u.partners.length === 1 && childrenOfUnion(ix, u.id).length) : undefined;
  const sharedOptions: [string, string][] = home && parents.length ? [['', t.form.bothParents(parents.map((p) => short(face(ix, p).name)).join(t.and))], ...(parents.length === 2 ? parents.map((p): [string, string] => [p, t.form.sharedOnly[o.tree.persons[p]!.sex](short(face(ix, p).name))]) : [])] : [];
  const mates = v.shared ? unions(ix, v.shared).filter((u) => u.id !== home?.id && partnerIn(u, v.shared)) : [];
  const [mateUnion, setMateUnion] = useState('');

  const old = useRef(kind === 'edit' ? filled() : undefined).current, was = kind === 'edit' ? mainClaim(ix, of, 'name')?.origin : undefined;
  const source = () => (old && old.from === v.from && old.origin === v.origin ? was : v.origin.trim() || (v.from === 'told' ? t.panel.told : t.panel.byYou));
  const input = (): PersonInput => ({
    sex: v.sex || 'u', name: { surname: nameCase(v.surname), given: nameCase(v.given), patronymic: nameCase(v.patronymic) }, maiden: nameCase(v.maiden), birth, birthPlace: v.birthPlace, death, deathPlace: v.living === 'yes' ? '' : v.deathPlace,
    ...(v.living === 'unknown' ? {} : { living: v.living === 'yes' }), note: v.note, origin: source(), status: v.status,
  });
  const save = (more: boolean, who?: Id, nameless = false, sure = false) => {
    if (!who && !nameless && !v.given.trim() && !v.surname.trim() && !v.maiden.trim()) { setErr(t.form.needName); first.current?.focus(); return; }
    if (!who && !sure && alike.length) { asked.current = performance.now(); setErr(''); setAsk(more ? 'more' : 'one'); return; }
    const p = input(), n = who ? named(face(ix, who).name) : named({ given: nameCase(v.given), surname: nameCase(v.surname || v.maiden) });
    try {
      if (kind === 'edit') commit(editPerson(o.tree, of, p, act('edited', n)), of);
      else {
        const add: Add = kind === 'child' ? { kind, of, ...(union ? { union } : {}) }
          : kind === 'spouse' ? { kind, of, ...(lone && v.adopt ? { adopt: lone.id } : {}) }
          : kind === 'sibling' ? (mateUnion && v.shared ? { kind: 'child', of: v.shared, union: mateUnion } : { kind, of, ...(v.shared ? { shared: v.shared } : {}) })
          : { kind, of };
        const r = addRelative(o.tree, add, who ?? p, act('added', n));
        commit(r.change, of);
        if (kind === 'father' || kind === 'mother') { ui.toggle(of, true); ui.toggle(r.id, true); ui.hold(of); }
        justAdded.current = r.id;
      }
    } catch (e) { if (e instanceof LoopError) { setErr(e instanceof ParentsError ? t.form.full : t.form.loop); return; } throw e; }
    drafts.delete(key); names.done(); setAsk('');
    if (more) { mine.current = {}; setV(blank()); setLast(n); first.current?.focus(); } else closeLayer();
  };

  const sexes = kind === 'sibling' ? t.form.sexes.sibling : kind === 'child' ? t.form.sexes.child : kind === 'spouse' ? t.form.sexes.spouse : t.form.sexes.default;
  const woman = v.sex !== 'm';
  const title = kind === 'edit' ? t.form.titles.edit : of === o.tree.me ? t.form.yours[kind] : t.form.of(t.form.titles[kind], whose(of));
  return (
    <Dialog label={title} onClose={closeLayer}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); save(false); }} noValidate>
        <header><h2>{title}</h2><button type="button" className="ic" aria-label={t.form.close} onClick={closeLayer}>×</button></header>
        <div className="fb">
          {(last || (kind !== 'edit' && of !== o.tree.me)) && <p className="mu">{last ? t.form.savedMore(last) : named(base.name)}</p>}
          {!(kind === 'father' || kind === 'mother') && <Choice label={t.form.sex} value={v.sex} options={(['f', 'm', 'u'] as const).map((s) => [s, sexes[s]])} onChange={(sex) => set({ sex })} />}
          {sharedOptions.length > 1 && many && <div className="wide"><Choice label={t.form.whichParents} value={v.shared} options={sharedOptions} onChange={(shared) => { set({ shared }); setMateUnion(''); }} /></div>}
          {mates.length > 0 && <div className="wide"><Choice label={t.form.otherParent} value={mateUnion} options={[...mates.map((u): [string, string] => [u.id, named(face(ix, partnerIn(u, v.shared)!).name)]), ['', t.form.otherNew]]} onChange={setMateUnion} /></div>}
          <label className="f">{t.form.given}<input ref={first} data-first {...name('given')} aria-invalid={!!err} aria-describedby={err ? 'form-err' : undefined} /></label>
          <label className="f">{t.form.patronymic}<input {...name('patronymic')} /></label>
          <label className="f">{t.form.surname}<input {...name('surname')} /></label>
          {woman && <label className="f">{v.sex === 'f' ? t.form.maidenF : t.form.maiden}<input {...name('maiden')} /></label>}
          <DateField label={t.form.birth} value={v.birth} onChange={(birth) => set({ birth })} field="birth" />
          <Choice label={t.form.living} value={v.living} options={(['yes', 'no', 'unknown'] as const).map((k) => [k, t.form.livingOpts[k]])} onChange={(living) => set({ living })} />
          {v.living !== 'yes' && <DateField label={t.form.death} value={v.death} onChange={(death) => set({ death })} field="death" />}

          {kind === 'sibling' && !parents.length && <p className="mu wide">{t.form.parentsUnknown}</p>}
          {lone && <label className="ck wide"><input type="checkbox" checked={v.adopt} onChange={(e) => set({ adopt: e.target.checked })} />{t.form.adopt(childrenOfUnion(ix, lone.id).map((c) => short(face(ix, c).name)).join(', '))}</label>}

          <details className="wide" open={!!(kind === 'edit' && (v.birthPlace || v.deathPlace || v.note || v.origin))}>
            <summary>{t.form.more}</summary>
            <div className="fb">
              <label className="f">{t.form.birthPlace}<input type="text" value={v.birthPlace} data-field="birthPlace" onChange={(e) => set({ birthPlace: e.target.value })} /></label>
              {v.living !== 'yes' && <label className="f">{t.form.deathPlace}<input type="text" value={v.deathPlace} onChange={(e) => set({ deathPlace: e.target.value })} /></label>}
              {/* Доведене документом чи знайдене в архіві однією кнопкою не міняємо: лишається саме джерело */}
              {(v.status === 'family' || v.status === 'hypothesis') && <Choice label={t.form.origin} value={v.from} options={(['own', 'told', 'guess'] as const).map((k) => [k, t.form.from[k]])} onChange={(from) => set({ from, status: from === 'guess' ? 'hypothesis' : 'family', ...(from === 'own' ? { origin: '' } : {}) })} />}
              {(v.from === 'told' || v.origin || (v.status !== 'family' && v.status !== 'hypothesis')) && <label className="f wide">{v.status === 'family' || v.status === 'hypothesis' ? t.form.who : t.form.origin}<input type="text" value={v.origin} onChange={(e) => set({ origin: e.target.value })} /></label>}
              <label className="f wide">{t.form.note}<textarea rows={3} value={v.note} onChange={(e) => set({ note: e.target.value })} /></label>
            </div>
          </details>
        </div>
        <footer>
          <div role="status" className="msgs">
            {!ask && warns.map((w) => <p key={w.code} className="warn">{t.warn(w)}</p>)}
            {alike.length > 0 && <div ref={question} className={ask ? 'ask' : 'warn'} tabIndex={-1} role="group" aria-label={ask ? t.form.again(alike.length) : t.form.similar}><p>{ask ? t.form.again(alike.length) : t.form.similar}</p>{alike.map((x) => <p key={x} className="like"><span>{named(face(ix, x).name)}, {life(face(ix, x))}{place(x) && <small>{place(x)}</small>}</span><button type="button" className={ask ? 'btn' : 'lnk'} onClick={() => save(false, x)}>{t.form.itsThem[o.tree.persons[x]!.sex]}</button></p>)}</div>}
            {err && <p id="form-err" className="warn">{err} {err === t.form.needName && kind !== 'edit' && <button type="button" className="lnk" onClick={() => save(false, undefined, true)}>{t.form.unknown}</button>}</p>}
          </div>
          {ask ? <div className="acts end">
            <button type="button" className="btn" onClick={() => { setAsk(''); first.current?.focus(); }}>{t.form.back}</button>
            {/* Жодна відповідь не виділена: синя кнопка підштовхувала б додати двійника. Подвійний дотик до «Зберегти» не має відповісти на запитання, якого людина ще не прочитала */}
            <button type="button" className="btn" onClick={() => { if (performance.now() - asked.current > 500) save(ask === 'more', undefined, false, true); }}>{t.form.sure}</button>
          </div> : <div className="acts end">
            {(kind === 'sibling' || kind === 'child') && <button type="button" className="btn" onClick={() => save(true)}>{t.form.saveMore}</button>}
            <button className="btn pri">{t.form.save}</button>
          </div>}
        </footer>
      </form>
    </Dialog>
  );
}
/** Яке поле відкрити першим, коли людина натиснула «+ Місце народження» в панелі. */
export const wanted: { current: 'birth' | 'birthPlace' | 'death' | null } = { current: null };
/** Кого щойно додали: після закриття форми дерево розкриває потрібну групу (V-13). */
export const justAdded: { current: Id | null } = { current: null };
