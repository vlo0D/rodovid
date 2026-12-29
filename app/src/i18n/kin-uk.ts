import type { Kin } from '../core/kinship';
import type { Id, Sex } from '../core/types';

/** Називний і родовий: «брат», «брата» — щоб складати «дружина брата». */
type Term = [string, string];
const by = (s: Sex, m: Term, f: Term, u: Term): Term => (s === 'm' ? m : s === 'f' ? f : u);
const join = (t: Term, tail: string): Term => (tail ? [`${t[0]} ${tail}`, `${t[1]} ${tail}`] : t);
const FAR = (s: Sex): Term => by(s, ['далекий родич', 'далекого родича'], ['далека родичка', 'далекої родички'], ['далекий родич', 'далекого родича']);
const NTH = ['', '', 'двоюрідн', 'троюрідн', 'чотириюрідн', 'п’ятиюрідн'];

const child = (s: Sex) => by(s, ['син', 'сина'], ['дочка', 'дочки'], ['дитина', 'дитини']);
const sibling = (s: Sex) => by(s, ['брат', 'брата'], ['сестра', 'сестри'], ['брат чи сестра', 'брата чи сестри']);
const parent = (s: Sex) => by(s, ['батько', 'батька'], ['мама', 'мами'], ['один із батьків', 'одного з батьків']);
const spouse = (s: Sex) => by(s, ['чоловік', 'чоловіка'], ['дружина', 'дружини'], ['партнер', 'партнера']);
const partner = (s: Sex) => by(s, ['партнер', 'партнера'], ['партнерка', 'партнерки'], ['партнер', 'партнера']);
const adoptive = (s: Sex) => by(s, ['прийомний батько', 'прийомного батька'], ['прийомна мама', 'прийомної мами'], ['один із прийомних батьків', 'одного з прийомних батьків']);
const stepParent = (s: Sex) => by(s, ['вітчим', 'вітчима'], ['мачуха', 'мачухи'], ['один із прийомних батьків', 'одного з прийомних батьків']);
const HALF = { father: 'по батькові', mother: 'по мамі', parent: '(спільний один із батьків)' } as const;

/** form 1 — родовий відмінок: «мама діда». */
export function kinWords(sexOf: (id: Id) => Sex, form: 0 | 1 = 0) {
  const ancestor = (up: number, id: Id): Term => {
    const s = sexOf(id);
    if (up === 1) return parent(s);
    const pra = 'пра'.repeat(up - 2);
    return by(s, [`${pra}дід`, `${pra}діда`], [`${pra}бабуся`, `${pra}бабусі`], ['предок', 'предка']);
  };
  const side = (line: Id[]) => (line[1] ? { m: 'по батькові', f: 'по мамі', u: '' }[sexOf(line[1])] : '');

  const term = (k: Kin): Term => {
    if (k.type === 'me') return ['ви', 'вас'];
    if (k.type === 'none') return ['зв’язок невідомий', 'людини без зв’язку'];
    if (k.type === 'marriage') {
      if (k.of.type === 'marriage' && k.of.of.type === 'marriage') return by(k.sex, ['родич через шлюб', 'родича через шлюб'], ['родичка через шлюб', 'родички через шлюб'], ['родич через шлюб', 'родича через шлюб']);
      const alike = k.of.type !== 'none' && k.sex !== 'u' && sexOf(k.of.id) === k.sex; // пара однієї статі
      const w = k.step === 'spouse' && alike ? partner(k.sex) : k.link ? { adopted: adoptive, step: stepParent }[k.link](k.sex) : { spouse, parent, child, sibling }[k.step](k.sex);
      return k.of.type === 'me' ? w : join(w, term(k.of)[1]);
    }
    const { up, down, sex: s, line } = k;
    if (down === 0) { const t = ancestor(up, k.id); return up > 1 ? join(t, side(line)) : t; }
    if (up === 0) {
      if (down === 1) return child(s);
      const pra = 'пра'.repeat(down - 2);
      return by(s, [`${pra}${down > 2 ? 'внук' : 'онук'}`, `${pra}${down > 2 ? 'внука' : 'онука'}`], [`${pra}${down > 2 ? 'внучка' : 'онука'}`, `${pra}${down > 2 ? 'внучки' : 'онуки'}`], ['нащадок', 'нащадка']);
    }
    const of = () => ancestor(up - 1, line[up - 1]!)[1];
    if (down === 1) {
      const half = k.half ? HALF[k.half] : '';
      if (up === 1) return join(sibling(s), half);
      if (up === 2) {
        const t = by(s, ['дядько', 'дядька'], ['тітка', 'тітки'], ['дядько чи тітка', 'дядька чи тітки']);
        return half ? [`${t[0]}, ${sibling(s)[0]} ${of()} ${half}`, t[1]] : join(t, side(line));
      }
      return join(join(sibling(s), of()), half);
    }
    if (up === down) {
      const n = NTH[up];
      return n ? by(s, [`${n}ий брат`, `${n}ого брата`], [`${n}а сестра`, `${n}ої сестри`], [`${n}ий брат чи сестра`, `${n}ого брата чи сестри`]) : FAR(s);
    }
    const nephew = by(s, ['племінник', 'племінника'], ['племінниця', 'племінниці'], ['дитина брата чи сестри', 'дитини брата чи сестри']);
    if (up === 1 && down === 2) return nephew;
    if (up === 1 && down === 3) return by(s, ['внучатий племінник', 'внучатого племінника'], ['внучата племінниця', 'внучатої племінниці'], FAR(s));
    if (up === 2 && down === 3) return by(s, ['двоюрідний племінник', 'двоюрідного племінника'], ['двоюрідна племінниця', 'двоюрідної племінниці'], FAR(s));
    if (up === 3 && down === 2) return by(s, ['двоюрідний дядько', 'двоюрідного дядька'], ['двоюрідна тітка', 'двоюрідної тітки'], FAR(s));
    if (down === 2) return join(nephew, of());
    return FAR(s);
  };
  return (k: Kin) => term(k)[form];
}
export const capital = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
/** Без сторони: «діда», а не «діда по батькові». */
export const bare = (s: string) => s.replace(/ по (батькові|мамі)$/, '');
