import { describe, expect, it } from 'vitest';
import { build, stressFamily } from '../core/fixtures';
import { kinship } from '../core/kinship';
import { indexTree } from '../core/tree';
import type { Id, Sex, Tree } from '../core/types';
import { capital, kinWords } from './kin-uk';

const speak = (tree: Tree) => {
  const { place } = kinship(indexTree(tree)), say = kinWords((id) => tree.persons[id]?.sex ?? 'u');
  return (id: Id) => say(place.get(id)!.kin);
};

/** Рід прямою лінією: a1 — батько, a2 — дід…; b2 — брат діда; c2x1, c2x2… — його нащадки. Усі чоловіки, f-… — жінки. */
function clan() {
  const b = build('me');
  b.person('me', 'f');
  let child = 'me';
  for (let g = 1; g <= 5; g++) {
    b.person(`a${g}`, 'm'); b.person(`m${g}`, 'f');
    const sib = g - 1;
    b.person(`b${sib}`, 'm'); b.person(`fb${sib}`, 'f'); b.person(`ub${sib}`, 'u');
    b.family(`u${g}`, [`a${g}`, `m${g}`], [child, `b${sib}`, `fb${sib}`, `ub${sib}`]);
    b.person(`h${sib}`, 'm'); b.person(`w${g}`, 'f'); b.family(`hu${g}`, [`a${g}`, `w${g}`], [`h${sib}`]);
    let p = `b${sib}`;
    for (let k = 1; k <= 4; k++) {
      for (const s of ['m', 'f', 'u'] as Sex[]) b.person(`c${sib}${s}${k}`, s);
      b.family(`cu${sib}${k}`, [p], [`c${sib}m${k}`, `c${sib}f${k}`, `c${sib}u${k}`]);
      p = `c${sib}m${k}`;
    }
    child = `a${g}`;
  }
  let p = 'me';
  for (let k = 1; k <= 4; k++) { for (const s of ['m', 'f', 'u'] as Sex[]) b.person(`k${s}${k}`, s); b.family(`ku${k}`, [p], [`km${k}`, `kf${k}`, `ku${k}`]); p = `km${k}`; }
  return b;
}

describe('слова родства (E01-REQ-02)', () => {
  const b = clan();
  b.person('muzh', 'm'); b.family('u-muzh', ['me', 'muzh']);
  b.person('svekruha', 'f'); b.person('dever', 'm'); b.family('u-sv', ['svekruha'], ['muzh', 'dever']);
  b.person('nevistka', 'f'); b.family('u-nev', ['km1', 'nevistka']);
  b.person('bratova', 'f'); b.family('u-bratova', ['b0', 'bratova']);
  b.person('diadyna', 'f'); b.family('u-diadyna', ['b1', 'diadyna']);
  b.person('ded-dever', 'm'); b.family('u-dd', ['ded-dever'], ['svekruha']);
  const say = speak(b.tree);
  it.each([
    ['me', 'ви'], ['a1', 'батько'], ['m1', 'мама'], ['a2', 'дід по батькові'], ['m2', 'бабуся по батькові'], ['a3', 'прадід по батькові'], ['m3', 'прабабуся по батькові'], ['a4', 'прапрадід по батькові'], ['m5', 'прапрапрабабуся по батькові'],
    ['b0', 'брат'], ['fb0', 'сестра'], ['ub0', 'брат чи сестра'], ['h0', 'брат по батькові'],
    ['b1', 'дядько по батькові'], ['fb1', 'тітка по батькові'], ['ub1', 'дядько чи тітка по батькові'], ['h1', 'дядько, брат батька по батькові'],
    ['b2', 'брат діда'], ['fb2', 'сестра діда'], ['h2', 'брат діда по батькові'], ['b3', 'брат прадіда'],
    ['km1', 'син'], ['kf1', 'дочка'], ['ku1', 'дитина'], ['km2', 'онук'], ['kf2', 'онука'], ['km3', 'правнук'], ['kf3', 'правнучка'], ['km4', 'праправнук'], ['ku3', 'нащадок'],
    ['c0m1', 'племінник'], ['c0f1', 'племінниця'], ['c0m2', 'внучатий племінник'], ['c0f2', 'внучата племінниця'],
    ['c1m1', 'двоюрідний брат'], ['c1f1', 'двоюрідна сестра'], ['c1m2', 'двоюрідний племінник'], ['c1f2', 'двоюрідна племінниця'],
    ['c2m1', 'двоюрідний дядько'], ['c2f1', 'двоюрідна тітка'], ['c2m2', 'троюрідний брат'], ['c2f2', 'троюрідна сестра'],
    ['c3m1', 'племінник прадіда'], ['c3m3', 'чотириюрідний брат'], ['c4m4', 'п’ятиюрідний брат'], ['c4m2', 'далекий родич'], ['c4f2', 'далека родичка'],
    ['muzh', 'чоловік'], ['svekruha', 'мама чоловіка'], ['dever', 'брат чоловіка'], ['nevistka', 'дружина сина'], ['bratova', 'дружина брата'], ['diadyna', 'дружина дядька по батькові'], ['ded-dever', 'родич через шлюб'],
  ])('%s — «%s»', (id, words) => expect(say(id)).toBe(words));

  it('важка родина: зведені, партнерка, прийомні, стать невідома', () => {
    const s = speak(stressFamily());
    expect(Object.fromEntries(['po-tatu', 'po-mami', 'nevidomo', 'baba', 'baba2', 'pradid2', 'mariia-1', 'partnerka', 'dytyna', 'pasynok', 'tittka', 'pryimak', 'chuzha'].map((i) => [i, s(i)]))).toEqual({
      'po-tatu': 'брат по батькові', 'po-mami': 'сестра по мамі', nevidomo: 'дитина брата чи сестри', baba: 'бабуся по батькові', baba2: 'бабуся по мамі', pradid2: 'предок по мамі', 'mariia-1': 'сестра діда',
      partnerka: 'партнерка сестри', dytyna: 'племінник', pasynok: 'син чоловіка', tittka: 'дружина дядька по батькові', pryimak: 'прийомний батько прабабусі по мамі', chuzha: 'зв’язок невідомий',
    });
  });
  it('пара однієї статі — партнер і партнерка, стать невідома — партнер', () => {
    for (const [mine, his, word] of [['m', 'm', 'партнер'], ['f', 'f', 'партнерка'], ['m', 'f', 'дружина'], ['f', 'm', 'чоловік'], ['f', 'u', 'партнер'], ['u', 'f', 'дружина']] as const) {
      const p = build('me'); p.person('me', mine); p.person('x', his); p.family('u', ['me', 'x']);
      expect(speak(p.tree)('x')).toBe(word);
    }
  });
  it('мої прийомні батьки поруч із рідними', () => {
    const p = build('me');
    p.person('me', 'f'); p.person('t', 'm'); p.person('pt', 'm'); p.person('pm', 'f'); p.person('v', 'm'); p.person('pb', 'f');
    p.family('u', ['t'], ['me']); p.family('up', ['pt', 'pm'], ['me'], undefined, 'adopted'); p.family('uv', ['v'], ['me'], undefined, 'step'); p.family('upb', ['pb'], ['pt']);
    const s = speak(p.tree);
    expect(['t', 'pt', 'pm', 'v', 'pb'].map(s)).toEqual(['батько', 'прийомний батько', 'прийомна мама', 'вітчим', 'мама прийомного батька']);
  });
  it('кожна людина в кожній ролі має непорожнє слово без «undefined»', () => {
    const t = stressFamily();
    for (const me of Object.keys(t.persons)) { const s = speak({ ...t, me }); for (const id of Object.keys(t.persons)) expect(s(id), `${me} → ${id}`).toMatch(/^[а-яіїєґ’ ,()]+$/); }
  });
  it('велика літера', () => { expect(capital('брат діда')).toBe('Брат діда'); expect(capital('')).toBe(''); });
});
