import { useSyncExternalStore } from 'react';
import type { FuzzyDate, Id, Sex } from '../core/types';
import { en } from './en';
import * as kinEn from './kin-en';
import * as kinUk from './kin-uk';
import { uk, type Dict } from './uk';

export type Lang = 'uk' | 'en';
export const LANGS: Record<Lang, string> = { uk: 'Українська', en: 'English' };
export type Look = 'auto' | 'light' | 'dark';

const keep = (k: string, v?: string) => { try { if (v === undefined) return localStorage.getItem(`rodovid.${k}`); localStorage.setItem(`rodovid.${k}`, v); } catch { /* сховище закрите: вибір діятиме до закриття вкладки */ } return null; };
/** Перший раз: українська тим, хто в Україні або має українську чи російську в браузері; решті англійська. */
function first(): Lang {
  const was = keep('lang');
  if (was === 'uk' || was === 'en') return was;
  if (typeof navigator === 'undefined' || !navigator.languages) return 'uk';
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return /^Europe\/(Kyiv|Kiev)$/.test(zone) || navigator.languages.some((l) => /^(uk|ru)/i.test(l)) ? 'uk' : 'en';
}
export let lang: Lang = typeof window === 'undefined' ? 'uk' : first();
/** Живе посилання на словник: читати під час малювання, а не в константу модуля. */
export let t: Dict = lang === 'en' ? en : uk;
export let look: Look = (keepLook(keep('look')));
function keepLook(v: string | null): Look { return v === 'light' || v === 'dark' ? v : 'auto'; }

const subs = new Set<() => void>();
const paint = () => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = lang;
  document.title = t.app;
  if (look === 'auto') delete root.dataset.theme; else root.dataset.theme = look;
};
export function setLang(l: Lang) { lang = l; t = l === 'en' ? en : uk; keep('lang', l); paint(); subs.forEach((f) => f()); }
export function setLook(l: Look) { look = l; keep('look', l); paint(); subs.forEach((f) => f()); }
export const usePrefs = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => `${lang}/${look}`);
paint();

// ---------- спорідненість ----------
const kin = () => (lang === 'en' ? kinEn : kinUk);
export const kinWords = (sexOf: (id: Id) => Sex, form: 0 | 1 = 0) => kin().kinWords(sexOf, form);
export const bare = (s: string) => kin().bare(s);
export { capital } from './kin-uk';

// ---------- дати ----------
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const plainEn = (s: string) => s.replace(/^(?:(\d\d)\.)?(\d\d)\.(\d{4})$/, (_, d: string | undefined, m: string, y: string) => `${d ? `${+d} ` : ''}${MONTHS[+m - 1]} ${y}`);
/**
 * Дата мовою інтерфейсу. У дереві вона лежить сталим записом («бл. 1890», «03.05.1935»), тож мову можна змінити будь-коли.
 * Чого parseDate не розпізнав, лишаємо так, як написала людина.
 */
export function dateText(d?: FuzzyDate): string {
  if (!d) return '';
  if (lang !== 'en' || !(d.from || d.to)) return d.text;
  return d.text.replace(/^(бл\.|до|після) (.+)$/, (_, w: string, x: string) => `${{ 'бл.': 'c.', до: 'before', після: 'after' }[w]} ${plainEn(x.replace(/-х$/, 's'))}`).replace(/^(\d{4})-ті$/, '$1s').replace(/^[\d.]+$/, plainEn);
}

// ---------- сталі написи, що лежать у дереві ----------
/** Назва дерева чи джерело, які дав сам застосунок, показуємо теперішньою мовою. */
export function stock(s?: string): string {
  if (!ownName(s)) return s ? t.start.mine : '';
  if (s === uk.panel.byYou || s === en.panel.byYou) return t.panel.byYou;
  if (s === uk.panel.told || s === en.panel.told) return t.panel.told;
  return s ?? '';
}
/** Назва, яку дала сама людина. Порожньо, якщо дерево названо за нас: тепер чи колись раніше. */
export const ownName = (s?: string) => (s && ![uk.start.mine, en.start.mine, 'Моя родина', 'My family'].includes(s) ? s : '');

// ---------- назви змін ----------
type Done = keyof Dict['done'];
/** Зміна зберігає не готовий напис, а ключ і слова до нього: журнал лишається читабельним після зміни мови. */
export const act = (key: Done, ...words: string[]) => [key, ...words].join('|');
export function actText(label: string): string {
  const [key, ...words] = label.split('|'), v = label.includes('|') || key! in t.done ? t.done[key as Done] : undefined;
  return typeof v === 'function' ? (v as (...a: string[]) => string)(...words) : v ?? label;
}
