import type { Sex } from './types';

const LATIN: Record<string, string> = { a: 'а', e: 'е', i: 'і', o: 'о', p: 'р', c: 'с', y: 'у', x: 'х', h: 'н', k: 'к', m: 'м', t: 'т', b: 'в' };

/** Для порівняння й пошуку; показуємо завжди оригінал (D-11). */
export function norm(s = ''): string {
  const low = s.normalize('NFC').toLowerCase().replace(/[’ʼ'`´"«».,()\-–]/g, '').replace(/\s+/g, ' ').trim();
  // латинські літери-двійники лише в словах, де вже є кирилиця
  return low.split(' ').map((w) => (/[а-яіїєґ]/.test(w) ? w.replace(/[a-z]/g, (c) => LATIN[c] ?? c) : w)).join(' ')
    .replace(/ґ/g, 'г').replace(/ё/g, 'е');
}

const SMALL = /^(?:фон|ван|дер|де|ла|огли|кизи|або|чи|та|і|й|von|van|der|de|la|or|and)$/;
/** Ім'я, набране самими малими, — з великої. Є хоч одна велика літера — людина знає, як пише: «фон Берг» не чіпаємо. */
export function nameCase(s: string): string {
  // Дешева перевірка першою: збирати вираз із \p{L} на слабкому телефоні довго, а порожніх і правильних полів більшість
  if (!s || s !== s.toLowerCase()) return s;
  return s.replace(/[\p{L}\p{M}'’ʼ`]+/gu, (w) => (SMALL.test(w) && w !== s.trim() ? w : w.replace(/\p{L}/u, (c) => c.toUpperCase())));
}

export function distance(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length]!;
}

/** Прізвище для людини іншої статі. Лише підказка у формі (D-9). */
export function surnameFor(s: string, sex: Sex): string {
  if (sex === 'f')
    return s.replace(/(ов|ев|єв|ін|їн|ин)$/, '$1а').replace(/([сцз])ький$/, '$1ька').replace(/ий$/, 'а').replace(/ній$/, 'ня');
  // «Тичина» й «Волошина» закінчуються однаково, тож «-ина» не чіпаємо
  if (sex === 'm')
    return s.replace(/(ов|ев|єв|ін|їн)а$/, '$1').replace(/([сцз])ька$/, '$1ький').replace(/([бвгґджзклмнпрстфхцчшщ])на$/, '$1ний');
  return s;
}

const IRREGULAR: Record<string, [string, string]> = {
  яків: ['Якович', 'Яківна'], ілля: ['Ілліч', 'Іллівна'], лука: ['Лукич', 'Луківна'], сава: ['Савич', 'Савівна'],
  кузьма: ['Кузьмич', 'Кузьмівна'], хома: ['Хомич', 'Хомівна'], григорій: ['Григорович', 'Григорівна'],
  микола: ['Миколайович', 'Миколаївна'], лев: ['Львович', 'Львівна'],
  федір: ['Федорович', 'Федорівна'], сидір: ['Сидорович', 'Сидорівна'], антін: ['Антонович', 'Антонівна'], прокіп: ['Прокопович', 'Прокопівна'],
  тиміш: ['Тимошович', 'Тимошівна'], никифір: ['Никифорович', 'Никифорівна'], ничипір: ['Ничипорович', 'Ничипорівна'],
};
/** По батькові від імені батька; порожньо, якщо не певні. */
export function patronymicFrom(father: string, sex: Sex): string {
  const g = father.trim().split(' ')[0] ?? '';
  if (sex === 'u' || g.length < 3) return '';
  const i = sex === 'm' ? 0 : 1;
  const irr = IRREGULAR[g.toLowerCase()];
  if (irr) return irr[i]!;
  if (/й$/.test(g)) return g.slice(0, -1) + ['йович', 'ївна'][i];
  if (/[бвгґджзклмнпрстфхцчшщ]$/.test(g)) return g + ['ович', 'івна'][i];
  if (/о$/.test(g)) return g.slice(0, -1) + ['ович', 'івна'][i];
  if (/ь$/.test(g)) return g.slice(0, -1) + ['ьович', 'івна'][i];
  return '';
}

/** Рід числівників: 1 брат, 2 брати, 5 братів. */
export function plural(n: number, one: string, few: string, many: string): string {
  const a = n % 10, b = n % 100;
  return `${n} ${a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many}`;
}

/** Адреси в тексті: крапка чи дужка в кінці речення до адреси не належить. */
const URLS = /https?:\/\/[^\s<>«»"]*[^\s<>«»".,;:!?)\]]/g;
export function linked(s: string): { text: string; url?: string }[] {
  const out: { text: string; url?: string }[] = [];
  let at = 0;
  for (const m of s.matchAll(URLS)) { if (m.index > at) out.push({ text: s.slice(at, m.index) }); out.push({ text: m[0], url: m[0] }); at = m.index + m[0].length; }
  if (at < s.length) out.push({ text: s.slice(at) });
  return out;
}
/** Адреса окремим рядком — це першоджерело: для нього є кнопка, а в тексті вона зайва. */
export function sources(s = ''): { text: string; urls: string[] } {
  const urls: string[] = [], rest = s.split('\n').filter((l) => { const p = linked(l.trim()), only = p.length === 1 && p[0]!.url; if (only) urls.push(only); return !only; });
  return { text: rest.join('\n').replace(/\n{3,}/g, '\n\n').trim(), urls: [...new Set(urls)] };
}
const SITES: [RegExp, string][] = [[/(^|\.)familysearch\.org$/, 'FamilySearch'], [/(^|\.)pamyat-naroda\.ru$/, '«Память народа»'], [/(^|\.)podvignaroda\.(ru|mil\.ru)$/, '«Подвиг народа»'], [/^commons\.wikimedia\.org$/, 'Wikimedia Commons']];
/** Назва сайта, яку впізнає людина, а не адреса. */
export function site(url: string): string {
  const host = new URL(url).hostname;
  return SITES.find(([r]) => r.test(host))?.[1] ?? host.replace(/^www\./, '');
}
