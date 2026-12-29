import type { FuzzyDate } from './types';

const MONTHS = ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'];
const MONTHS_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const stem = (w: string) => w.replace(/(ень|ня|ні|н|ий|ого|ому|(?<=листопад)[аі])$/, '');
/** Лише скорочення й відмінки назв місяців: «середина 1902» — не серпень, «Черкаси 1902» — не червень. */
const monthOf = (w: string) => (/^[a-z]/.test(w) ? MONTHS_EN.findIndex((m) => m.startsWith(w === 'sept' ? 'sep' : w)) : MONTHS.findIndex((m) => m.startsWith(w) || stem(m) === stem(w))) + 1;
const p2 = (n: number) => String(n).padStart(2, '0');
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const okYear = (y: number) => y >= 1000 && y <= 2200;

type Parts = { y: number; m?: number; d?: number };

function parts(s: string): Parts | null {
  let m = /^(\d{4})$/.exec(s);
  if (m) return { y: +m[1]! };
  m = /^(\d{1,2})[./](\d{4})$/.exec(s);
  if (m) return { m: +m[1]!, y: +m[2]! };
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  if (m) return { d: +m[1]!, m: +m[2]!, y: +m[3]! };
  m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(s);
  if (m) return { y: +m[1]!, m: +m[2]!, d: m[3] ? +m[3] : undefined };
  m = /^(?:(\d{1,2})(?:st|nd|rd|th)?\s+)?([а-яіїєґ]{3,}|[a-z]{3,})\.?,?\s+(\d{4})$/.exec(s);
  if (m) {
    const i = monthOf(m[2]!);
    if (i) return { d: m[1] ? +m[1] : undefined, m: i, y: +m[3]! };
  }
  // «March 14, 1992»
  m = /^([a-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/.exec(s);
  if (m) {
    const i = monthOf(m[1]!);
    if (i) return { d: +m[2]!, m: i, y: +m[3]! };
  }
  return null;
}

function valid({ y, m, d }: Parts): boolean {
  if (!okYear(y)) return false;
  if (m !== undefined && (m < 1 || m > 12)) return false;
  if (d !== undefined && (m === undefined || d < 1 || d > lastDay(y, m))) return false;
  return true;
}
const start = ({ y, m, d }: Parts) => `${y}-${p2(m ?? 1)}-${p2(d ?? 1)}`;
const end = ({ y, m, d }: Parts) => `${y}-${p2(m ?? 12)}-${p2(d ?? lastDay(y, m ?? 12))}`;
const show = ({ y, m, d }: Parts) => (m ? (d ? `${p2(d)}.` : '') + `${p2(m)}.` : '') + y;
const shift = (iso: string, days: number) => {
  const t = new Date(iso + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
};

/** «близько» — це плюс-мінус п'ять років. */
const ABOUT = 5;
const p4 = (n: number) => String(n).padStart(4, '0');
/** «1890-ті», «1890-х», «1890s» → 1890. */
const decade = (s: string) => { const y = /^(\d{3}0)(?:-?(?:ті|х|і)|'?s)$/.exec(s)?.[1]; return y && okYear(+y) ? +y : undefined; };

/**
 * Читає дату так, як її пишуть люди, українською чи англійською. Сам запис завжди однаковий («бл. 1890»), мову показу обирає dateText. Нерозпізнане зберігається текстом без меж:
 * краще лишити «перед війною», ніж відмовити чи вигадати рік (D-3).
 */
export function parseDate(input: string): FuzzyDate | null {
  const raw = input.trim();
  if (!raw || /^(невідомо|unknown|\?+|-|—)$/i.test(raw)) return null;
  const s = raw.toLowerCase().replace(/\s+/g, ' ').replace(/ ?(рр?\.?|рік|року|році|роки|років|роках)$/, '').replace(/^(?:[ув]|in|on) /, '').replace(/^the /, '').replace(/[–—]/g, '-');

  let m = /^(?:близько|біля|приблизно|бл\.?|десь|~|about |around |approx\.?|circa |ca?\.? ?(?=\d))\s*(?:[ув]\s+)?(.+)$/.exec(s) ?? /^(\d{4})\s*\?$/.exec(s);
  if (m) {
    const p = parts(m[1]!), ten = decade(m[1]!);
    if (p && valid(p)) return { text: `бл. ${show(p)}`, from: `${p4(p.y - ABOUT)}-01-01`, to: `${p.y + ABOUT}-12-31` };
    // «десь у 1890-х» — просто котрийсь із тих років, а «близько 1890-х» може бути й поруч
    if (ten && !s.startsWith('десь')) return { text: `бл. ${ten}-х`, from: `${p4(ten - ABOUT)}-01-01`, to: `${ten + 9 + ABOUT}-12-31` };
  }
  m = /^(?:до|перед|раніше|before)\s+(.+)$/.exec(s);
  if (m) {
    const p = parts(m[1]!);
    if (p && valid(p)) return { text: `до ${show(p)}`, to: shift(start(p), -1) };
  }
  m = /^(?:після|пізніше|after)\s+(.+)$/.exec(s);
  if (m) {
    const p = parts(m[1]!);
    if (p && valid(p)) return { text: `після ${show(p)}`, from: shift(end(p), 1) };
  }
  const ten = decade(s.replace(/^десь (?:[ув] )?/, ''));
  if (ten) return { text: `${ten}-ті`, from: `${ten}-01-01`, to: `${ten + 9}-12-31` };
  m = /^(?:(?:між|between|from)\s+)?(\d{4})\s*(?:-|і|та|або|чи|and|or|to|\/)\s*(\d{4})$/.exec(s);
  if (m) {
    const a = +m[1]!, b = +m[2]!;
    if (okYear(a) && okYear(b) && a < b) return { text: `${a}–${b}`, from: `${a}-01-01`, to: `${b}-12-31` };
  }
  const p = parts(s);
  if (p && valid(p)) return { text: show(p), from: start(p), to: end(p) };
  return { text: raw };
}

export const understood = (d: FuzzyDate | null | undefined) => !!d && !!(d.from || d.to);

/** Найраніший і найпізніший рік; undefined, якщо межі немає. */
export const yearFrom = (d?: FuzzyDate) => (d?.from ? +d.from.slice(0, 4) : undefined);
export const yearTo = (d?: FuzzyDate) => (d?.to ? +d.to.slice(0, 4) : undefined);

/** Один рік для сортування й підказок. */
export function year(d?: FuzzyDate): number | undefined {
  const a = yearFrom(d), b = yearTo(d);
  if (a !== undefined && b !== undefined) return Math.round((a + b) / 2);
  return a ?? b;
}
export const sortKey = (d?: FuzzyDate): string => d?.from ?? d?.to ?? '9999-99-99';

export type Precision = 'day' | 'month' | 'year' | 'loose' | 'text';
export function precision(d: FuzzyDate): Precision {
  if (!d.from || !d.to) return understood(d) ? 'loose' : 'text';
  if (d.from === d.to) return 'day';
  if (d.from.slice(0, 7) === d.to.slice(0, 7)) return 'month';
  return d.from.slice(0, 4) === d.to.slice(0, 4) ? 'year' : 'loose';
}

// ---------- набір у полі ----------
export type How = 'exact' | 'about' | 'before' | 'after' | 'between';
/** Слова мови, якою набирають: «близько», «до», «після», «між», «і». */
export type HowWords = Record<Exclude<How, 'exact'> | 'and', string>;
const LEAD: [How, RegExp][] = [
  ['about', /^(?:близько|біля|приблизно|бл\.?|десь|~|about|around|approx\.?|circa|ca?\.?(?=\s*\d))(?=[\s\d]|$)\s*(?:[ув]\s+)?/i],
  ['before', /^(?:до|перед|раніше|before)(?=\s|$)\s*/i], ['after', /^(?:після|пізніше|after)(?=\s|$)\s*/i], ['between', /^(?:між|between|from)(?=\s|$)\s*/i],
];
const RANGE = /^\d{4}\s*[-–—]\s*\d*$/;
const split = (s: string): [How, string] => {
  const v = s.trimStart();
  for (const [how, re] of LEAD) { const m = re.exec(v); if (m) return [how, v.slice(m[0].length)]; }
  return RANGE.test(v) ? ['between', v] : /^\d{4}\s*\?$/.test(v) ? ['about', v.slice(0, 4)] : ['exact', v];
};
export const howOf = (s: string): How => split(s)[0];
/** Саме слово без дати: «близько ». */
export const onlyHow = (s: string) => split(s)[0] !== 'exact' && !split(s)[1].trim();
/** Дату лишаємо, міняємо лише слово перед нею. */
export function withHow(s: string, how: How, w: HowWords): string {
  const [was, body] = split(s), y = /\d{4}/.exec(body)?.[0] ?? '';
  const date = was !== 'between' && understood(parseDate(body)) ? body.trim() : y;
  if (how === 'exact') return date;
  return how === 'between' ? `${w.between} ${y && `${y} ${w.and} `}` : `${w[how]} ${date}`;
}
/** Чи набирають самими цифрами: тоді на телефоні досить цифрової клавіатури. */
export const digitsOnly = (s: string, w: HowWords) => !/\p{L}/u.test(split(s)[1].replace(` ${w.and}`, ''));

/** 5–8 цифр поспіль. Роки з 1300-го починаються не з місяця, тож «031980» — це березень 1980-го, а «19031980» — 19 березня. */
function dots(d: string): string {
  const a = +d.slice(0, 2), b = +d.slice(2, 4), day = a >= 1 && a <= 31, month = (n: number) => n >= 1 && n <= 12;
  if (day && month(b)) return `${d.slice(0, 2)}.${d.slice(2, 4)}.${d.slice(4)}`;
  if (month(a) && d.length <= 6) return `${d.slice(0, 2)}.${d.slice(2)}`;
  return okYear(+d.slice(0, 4)) ? `${d.slice(0, 4)}–${d.slice(4)}` : d;
}
/**
 * Крапки стають самі, коли набирають у кінці рядка: до чотирьох цифр це рік, із п'ятої — повна дата.
 * Стирання забирає й роздільник, який поставили ми. Решту не чіпаємо.
 */
export function typeDate(was: string, now: string, w: HowWords): string {
  if (now.length < was.length) {
    if (was.length - now.length > 1 || !was.startsWith(now)) return now;
    const and = ` ${w.and}`, end = [`${and} `, and, '.', '–'].find((x) => now.endsWith(x));
    return end && /\d/.test(now) ? now.slice(0, -end.length) : now;
  }
  // Зайва цифра після повної дати — випадковий дотик
  if (/\d$/.test(now) && now.startsWith(was) && now.length === was.length + 1 && /(?:^|\D)\d{1,2}\.\d{1,2}\.\d{4}$/.test(was)) return was;
  const m = /^(\D*)(\d[\d.,]*\d|\d)$/.exec(now);
  if (!m || now === was) return now;
  const lead = m[1]!, d = m[2]!.replace(/,/g, '.');
  if (howOf(lead) === 'between') return /^\d{4,8}$/.test(d) ? `${lead}${d.slice(0, 4)} ${w.and} ${d.slice(4)}` : lead + d;
  if (/^\d{5,8}$/.test(d)) return lead + dots(d);
  return lead + d.replace(/^(\d{1,2})\.(0[1-9]|1[0-2])(\d{1,4})$/, '$1.$2.$3');
}
