import type { Kin } from '../core/kinship';
import type { Id, Sex } from '../core/types';

const by = (s: Sex, m: string, f: string, u: string) => (s === 'm' ? m : s === 'f' ? f : u);
const FAR = 'distant relative';
/** «great-» скільки треба; далі трьох краще числом, ніж низкою однакових слів. */
const great = (n: number) => (n <= 0 ? '' : n > 3 ? `${n}× great-` : 'great-'.repeat(n));
const own = (s: string) => (s === 'you' ? 'your' : `${s}’s`);

const parent = (s: Sex) => by(s, 'father', 'mother', 'parent');
const sibling = (s: Sex) => by(s, 'brother', 'sister', 'sibling');
const child = (s: Sex) => by(s, 'son', 'daughter', 'child');
const spouse = (s: Sex) => by(s, 'husband', 'wife', 'partner');

/** form 1 — чий: «grandfather’s». */
export function kinWords(sexOf: (id: Id) => Sex, form: 0 | 1 = 0) {
  const ancestor = (up: number, id: Id) => (up === 1 ? parent(sexOf(id)) : `${great(up - 2)}${by(sexOf(id), 'grandfather', 'grandmother', 'grandparent')}`);
  const side = (line: Id[]) => (line[1] ? { m: 'paternal ', f: 'maternal ', u: '' }[sexOf(line[1])] : '');

  const term = (k: Kin): string => {
    if (k.type === 'me') return 'you';
    if (k.type === 'none') return 'relation unknown';
    if (k.type === 'marriage') {
      if (k.of.type === 'marriage' && k.of.of.type === 'marriage') return 'relative by marriage';
      const alike = k.of.type !== 'none' && k.sex !== 'u' && sexOf(k.of.id) === k.sex;
      const w = k.step === 'spouse' && alike ? 'partner' : k.link ? `${{ adopted: 'adoptive ', step: 'step' }[k.link]}${parent(k.sex)}` : { spouse, parent, child, sibling }[k.step](k.sex);
      return k.of.type === 'me' ? w : `${own(term(k.of))} ${w}`;
    }
    const { up, down, sex: s, line } = k;
    if (down === 0) return `${up > 1 ? side(line) : ''}${ancestor(up, k.id)}`;
    if (up === 0) return down === 1 ? child(s) : `${great(down - 2)}${by(s, 'grandson', 'granddaughter', 'grandchild')}`;
    const half = k.half ? 'half-' : '';
    if (down === 1) {
      if (up === 1) return `${half}${sibling(s)}`;
      if (half) return `${ancestor(up - 1, line[up - 1]!)}’s half-${sibling(s)}`;
      return `${side(line)}${great(up - 2)}${by(s, 'uncle', 'aunt', 'aunt or uncle')}`;
    }
    if (up === 1) return `${great(down - 2)}${by(s, 'nephew', 'niece', 'niece or nephew')}`;
    const degree = ['', 'first', 'second', 'third', 'fourth', 'fifth'][Math.min(up, down) - 1], apart = Math.abs(up - down);
    if (!degree) return FAR;
    return `${degree} cousin${apart === 0 ? '' : apart === 1 ? ' once removed' : apart === 2 ? ' twice removed' : ` ${apart} times removed`}`;
  };
  return (k: Kin) => (form ? own(term(k)) : term(k));
}
/** Без сторони: «grandfather’s», а не «paternal grandfather’s». */
export const bare = (s: string) => s.replace(/^(paternal|maternal) /, '');
