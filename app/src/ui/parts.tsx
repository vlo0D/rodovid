import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { t } from '../i18n';

/*
 * Набір компонентів (AD-20). Екрани складаються лише з нього: свої кнопки, поля, рядки чи віконця вони не малюють, за цим стежить parts.test.ts.
 * Бракує вигляду — додаємо його тут, одразу для всіх. Власні деталі має тільки дерево: картки, лінії, кружечки предків.
 */

const ICONS = {
  share: 'M18 2.5a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5M6 9.25a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5M18 16a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5M8.4 10.65l7.2-4M8.4 13.35l7.2 4',
  out: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11', redo: 'm15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13', edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', done: 'm5 12 5 5L20 7', close: 'M6 6l12 12M18 6 6 18', left: 'm15 5-7 7 7 7', right: 'm9 5 7 7-7 7', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  bin: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5', scheme: 'M3 9.5h6v5H3zM15 3.5h6v5h-6zM15 15.5h6v5h-6zM9 12h3M15 6h-3v12h3', list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', gens: 'm5 17 5-5-5-5M13 17l5-5-5-5', fit: 'M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5',
  sibs: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75', down: 'm6 9 6 6 6-6', up: 'm6 15 6-6 6 6', family: 'M2.5 3.5h11v6h-11zM8 3.5v6M8 9.5v4M4.5 18v-4.5h14V18M2.5 18h5v3.5h-5zM16 18h5v3.5h-5z', eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6', shut: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M4 20 20 4', me: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8', more: 'M5 12h.01M12 12h.01M19 12h.01',
};
export type IconName = keyof typeof ICONS;
export const Icon = ({ name }: { name: IconName }) => <svg className={name === 'more' ? 'i fat' : 'i'} viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d={ICONS[name]} /></svg>;

// ---------- дії ----------
type Press = ButtonHTMLAttributes<HTMLButtonElement>;
const KINDS = { soft: 'btn', main: 'btn pri', danger: 'btn bad', text: 'lnk' };
/** main — одна головна дія на екрані; danger — видалення; text — дія в рядку тексту. value — що за нею, праворуч. */
export function Button({ kind = 'soft', icon, value, busy, children, ...p }: Press & { kind?: keyof typeof KINDS; icon?: ReactNode; value?: ReactNode; busy?: boolean }) {
  return <button type="button" aria-disabled={busy} {...p} className={`${KINDS[kind]}${value === undefined ? '' : ' two'}`}>{icon}{value === undefined ? children : <><span>{children}</span><small>{value}</small></>}</button>;
}
/** Сам значок. Лише для звичного: закрити, назад, змінити, видалити, копіювати. */
export const IconButton = ({ icon, label, danger, ...p }: Press & { icon: IconName; label: string; danger?: boolean }) => <button type="button" title={label} {...p} aria-label={label} className={`ic${danger ? ' del' : ''}`}><Icon name={icon} /></button>;
/** Дія на смузі вгорі: значок зі словом. badge — скільки там нового. */
export function Tool({ icon, badge, children, className, ...p }: Press & { icon: IconName; badge?: number }) {
  return <button type="button" {...p} className={`tool${className ? ` ${className}` : ''}`}><Icon name={icon} /><span>{children}</span>{!!badge && <Badge>{badge}</Badge>}</button>;
}
export const Badge = ({ children }: { children: ReactNode }) => <small className="hot">{children}</small>;
/** Адреса на іншому сайті, відкривається окремо. */
export const Out = ({ href, children }: { href: string; children: ReactNode }) => <a className="btn" href={href} target="_blank" rel="noopener noreferrer">{children}<Icon name="out" /></a>;
interface Pick { label: string; accept: string; busy?: boolean; onPick: (f: File) => void; ref?: Ref<HTMLInputElement> }
const Hidden = ({ accept, busy, onPick, ref }: Pick) => <input ref={ref} type="file" disabled={busy} accept={accept} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPick(f); }} />;
/** Вибір файла виглядає як звичайна кнопка. */
export const FilePick = ({ kind = 'soft', ...p }: Pick & { kind?: 'soft' | 'text' }) => <label className={`${KINDS[kind]} file`} aria-disabled={p.busy}>{p.label}<Hidden {...p} /></label>;
/** Кнопки поруч; col — одна під одною. */
export const Actions = ({ col, children }: { col?: boolean; children: ReactNode }) => <div className={`acts${col ? ' col' : ''}`}>{children}</div>;

// ---------- поля ----------
interface Around { label: string; hint?: ReactNode; wide?: boolean; /** Значок у самому полі. */ inside?: ReactNode; /** Кнопка поруч. */ beside?: ReactNode }
interface Bind { id: string; 'aria-describedby'?: string }
/** Підпис згори, поле, пояснення знизу: так виглядає кожне поле в додатку. */
export function Field({ label, hint, wide, inside, beside, children }: Around & { children: (b: Bind) => ReactNode }) {
  const id = useId();
  return (
    <div className={`f${wide ? ' wide' : ''}`}><label htmlFor={id}>{label}</label>
      <div className="fl"><span className={`fi${inside ? ' has' : ''}`}>{children({ id, ...(hint ? { 'aria-describedby': `${id}h` } : {}) })}{inside}</span>{beside}</div>
      {hint && <small id={`${id}h`}>{hint}</small>}
    </div>
  );
}
type Typed = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'children'>;
export function TextField({ label, hint, wide, inside, beside, value, onChange, ...p }: Around & Typed & { value: string; onChange?: (v: string, e: HTMLInputElement) => void; ref?: Ref<HTMLInputElement>; 'data-first'?: boolean; 'data-field'?: string }) {
  return <Field {...{ label, hint, wide, inside, beside }}>{(b) => <input type="text" autoComplete="off" {...b} {...p} value={value} onChange={(e) => onChange?.(e.target.value, e.target)} />}</Field>;
}
export const TextArea = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => <Field label={label} wide>{(b) => <textarea rows={3} {...b} value={value} onChange={(e) => onChange(e.target.value)} />}</Field>;
/** Пошук: підпис у самому полі, бо воно завжди порожнє, доки не шукають. */
export const SearchField = ({ label, value, onChange, ...p }: Typed & { label: string; value: string; onChange: (v: string) => void }) => <input type="search" autoComplete="off" {...p} aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} />;
/** Значення, напис і, якщо він іншою мовою, його мова. */
type Options<T extends string> = readonly (readonly [T, string, string?])[];
/** Список. У рядку він без рамки, у формі — як решта полів. */
export function Select<T extends string>({ label, value, options, onChange, id }: { label?: string; value: T; options: Options<T>; onChange: (v: T) => void; id?: string }) {
  return <span className="pick"><select id={id} aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><Icon name="down" /></span>;
}
/** Той самий список під самим значком: для уточнення, без якого зазвичай обходяться. */
export function IconSelect<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Options<T>; onChange: (v: T) => void }) {
  return <span className="how"><Icon name="down" /><select aria-label={label} title={label} value={value} onChange={(e) => onChange(e.target.value as T)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></span>;
}
/** Кілька коротких відповідей, усі на виду. Довгі стають одна під одною. */
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T | ''; options: Options<T>; onChange: (v: T) => void }) {
  const name = useId(), tall = Math.max(...options.map(([, l]) => l.length)) * options.length > 36;
  return (
    <fieldset className="choice"><legend>{label}</legend><div className={`seg${tall ? ' tall' : ''}`}>
      {options.map(([v, l, lang]) => <label key={v} lang={lang}><input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} /><span>{l}</span></label>)}
    </div></fieldset>
  );
}
/** Перемикач виглядів: та сама смуга, що й Choice, але діє одразу. */
export function Switch<T extends string>({ label, value, options, onChange, className, icons }: { label: string; value: T; options: Options<T>; onChange: (v: T) => void; className?: string; icons?: boolean }) {
  return <div className={`seg${className ? ` ${className}` : ''}`} role="group" aria-label={label}>{options.map(([v, l, lang]) => <button type="button" key={v} lang={lang} aria-pressed={v === value} onClick={() => onChange(v)}>{icons && <Icon name={v as unknown as IconName} />}{l}</button>)}</div>;
}
/** Смуга значків поверх полотна: масштаб, гортання сторінок. */
export const Strip = ({ label, turn, children }: { label: string; turn?: boolean; children: ReactNode }) => <div className={`seg zoom${turn ? ' turn' : ''}`} role="group" aria-label={label}>{children}</div>;
export const Check = ({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) => <label className="ck wide"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />{children}</label>;

// ---------- рядки ----------
/** Список рядків: люди, дії меню, налаштування. label — підпис згори, такий самий, як у поля. */
export function Rows({ label, children }: { label?: ReactNode; children: ReactNode }) {
  const id = useId();
  return <>{label && <h3 id={id}>{label}</h3>}<ul className="lst" aria-labelledby={label ? id : undefined}>{children}</ul></>;
}
interface RowText { title: ReactNode; sub?: ReactNode; end?: ReactNode }
const line = ({ title, sub, end }: RowText) => <><span className="rt">{title}{sub && <small>{sub}</small>}</span>{end && <span className="re">{end}</span>}</>;
/** Рядок: що це, дрібніше пояснення, праворуч значення або дія. Натискається весь, коли є onClick. children — те, що розкрилося під ним. */
export function Row({ title, sub, end, danger, onClick, children, ...p }: Omit<Press, 'title'> & RowText & { danger?: boolean }) {
  return <li>{onClick ? <button type="button" {...p} className={danger ? 'rw del' : 'rw'} onClick={onClick}>{line({ title, sub, end })}</button> : <div className="rw">{line({ title, sub, end })}</div>}{children}</li>;
}
/** Рядок меню, що відкриває файл. */
export const RowFile = (p: Pick) => <li><label className="rw file">{p.label}<Hidden {...p} /></label></li>;

// ---------- повідомлення ----------
export const Hint = ({ children, ...p }: { children: ReactNode; id?: string; role?: string; className?: string }) => <p {...p} className={`mu${p.className ? ` ${p.className}` : ''}`}>{children}</p>;
export const Alert = ({ children, id, quiet }: { children: ReactNode; id?: string; quiet?: boolean }) => <p id={id} className="warn" role={quiet ? undefined : 'alert'}>{children}</p>;
/** Запитання або прохання посеред екрана. */
export const Note = ({ label, children }: { label?: string; children: ReactNode }) => <div className="note" role={label ? 'group' : undefined} aria-label={label}>{children}</div>;
/** «Точно?» на тому самому місці, де натиснули. Вибір клавіатури стає на безпечну відповідь. */
export function Confirm({ text, yes, no = t.form.cancel, onYes, onNo }: { text: string; yes: string; no?: string; onYes: () => void; onNo: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector('button')?.focus({ preventScroll: true }); ref.current?.scrollIntoView({ block: 'nearest' }); }, []);
  return <div ref={ref}><Note label={text}><p>{text}</p><Actions><Button onClick={onNo}>{no}</Button><Button kind="danger" onClick={onYes}>{yes}</Button></Actions></Note></div>;
}
/** Те, що потрібне не всім і не щоразу. */
export const More = ({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) => <details className="wide" open={open}><summary>{title}</summary>{children}</details>;
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="in empty"><h2>{title}</h2>{children}</div>;

// ---------- вікна ----------
/** Повертає вибір клавіатури туди, де людина працювала, якщо кнопки вже немає. */
export function refocus(id?: string) {
  requestAnimationFrame(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    (id ? document.querySelector<HTMLElement>(`.body main [data-p="${CSS.escape(id)}"]`) : document.querySelector<HTMLElement>('.panel .do .btn'))?.focus({ preventScroll: true });
  });
}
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
/** Заголовок вікна з хрестиком. */
export const Head = ({ title, onClose }: { title: string; onClose?: () => void }) => <header><h2>{title}</h2>{onClose && <IconButton icon="close" label={t.form.close} onClick={onClose} />}</header>;
/**
 * Звичайне вікно: заголовок, вміст, унизу повідомлення й кнопки. З onSubmit це форма у дві колонки.
 * asks — вікно-запитання: хрестика немає, треба обрати відповідь.
 */
export function Window({ title, onClose, onSubmit, asks, messages, actions, children }: { title: string; onClose: () => void; onSubmit?: () => void; asks?: boolean; messages?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const inner = <>
    <Head title={title} onClose={asks ? undefined : onClose} />
    <div className={`fb${onSubmit ? ' pair' : ''}`}>{children}</div>
    {actions && <footer>{messages !== undefined && <div className="msgs" role="status">{messages}</div>}<div className="acts end">{actions}</div></footer>}
  </>;
  return <Dialog label={title} onClose={onClose}>{onSubmit ? <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>{inner}</form> : <div className="form">{inner}</div>}</Dialog>;
}
