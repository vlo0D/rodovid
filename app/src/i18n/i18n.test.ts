import { afterEach, describe, expect, it } from 'vitest';
import { parseDate } from '../core/dates';
import { indexTree } from '../core/tree';
import { kinship } from '../core/kinship';
import { stressFamily } from '../core/fixtures';
import { sampleTree } from '../data/sample';
import { act, actText, dateText, kinWords, ownName, setLang, stock } from './index';
import { en } from './en';
import { uk } from './uk';

afterEach(() => setLang('uk'));
const CYR = /[а-яіїєґ]/i;

/** Усі написи словника: рядки, списки, функції з умовними словами. */
function words(x: unknown, path = ''): [string, string][] {
  if (typeof x === 'string') return [[path, x]];
  if (typeof x === 'function') {
    if (path === '.warn') return (['death-before-birth', 'very-old', 'parent-too-young', 'parent-too-old', 'born-after-parent-death', 'born-in-future'] as const).map((code) => [`${path}.${code}`, (x as (w: object) => string)({ code, age: 3 })]);
    const args = /half$/.test(path) ? ['father', 'm'] : /tree\.of$/.test(path) ? ['mother', 'X'] : /done\.(accepted|rejected)$/.test(path) ? ['birth', 'X'] : /done\.status$/.test(path) ? ['family', 'X'] : [2, 3, 4, 5];
    return [[path, (x as (...a: unknown[]) => string)(...args.map((a) => (typeof a === 'number' && !/(count|kids|brothers|sisters|sibs|more|gen|facts|mats|left|exampleNote|notFive|time)$/.test(path) ? 'X' : a)))]];
  }
  return Object.entries(x as object).flatMap(([k, v]) => words(v, `${path}.${k}`));
}

describe('дві мови', () => {
  it('англійський словник без кирилиці й без порожніх написів', () => {
    for (const [path, s] of words(en)) { expect(s, path).not.toMatch(CYR); expect(s.trim(), path).not.toBe(''); expect(s, path).not.toMatch(/undefined|NaN/); }
  });
  it('обидва словники мають ті самі ключі', () => {
    expect(words(en).map(([p]) => p).sort()).toEqual(words(uk).map(([p]) => p).sort());
  });
  it('спорідненість названо англійською для кожного в дереві', () => {
    setLang('en');
    for (const tree of [sampleTree('en'), stressFamily()]) {
      const k = kinship(indexTree(tree)), sex = (id: string) => tree.persons[id]!.sex;
      for (const [, p] of k.place) for (const form of [0, 1] as const) expect(kinWords(sex, form)(p.kin)).not.toMatch(CYR);
    }
  });
  it.each([
    ['petro', 'paternal grandfather', 'paternal grandfather’s'], ['vasyl', 'maternal grandfather', 'maternal grandfather’s'], ['ivan', 'paternal great-grandfather', 'paternal great-grandfather’s'],
    ['taras', 'brother', 'brother’s'], ['maksym', 'husband', 'husband’s'], ['solomiia', 'daughter', 'daughter’s'], ['oksana', 'maternal aunt', 'maternal aunt’s'], ['roman', 'first cousin', 'first cousin’s'],
    ['oleh', 'mother’s half-brother', 'mother’s half-brother’s'], ['nadiia', 'maternal grandfather’s wife', 'maternal grandfather’s wife’s'], ['halyna', 'paternal great-aunt', 'paternal great-aunt’s'], ['olena', 'you', 'your'],
  ])('%s — %s', (id, name, whose) => {
    setLang('en');
    const tree = sampleTree('en'), k = kinship(indexTree(tree)).place.get(id)!.kin, sex = (x: string) => tree.persons[x]!.sex;
    expect(kinWords(sex)(k)).toBe(name);
    expect(kinWords(sex, 1)(k)).toBe(whose);
  });
});

describe('дати двома мовами', () => {
  it.each([
    ['about 1890', 'бл. 1890', 'c. 1890'], ['c. 1890', 'бл. 1890', 'c. 1890'], ['c1890', 'бл. 1890', 'c. 1890'], ['circa 1890', 'бл. 1890', 'c. 1890'], ['before 1914', 'до 1914', 'before 1914'], ['after 1945', 'після 1945', 'after 1945'],
    ['14 March 1992', '14.03.1992', '14 Mar 1992'], ['March 14, 1992', '14.03.1992', '14 Mar 1992'], ['3rd May 1935', '03.05.1935', '3 May 1935'], ['Sept 1901', '09.1901', 'Sep 1901'], ['Nov 2004', '11.2004', 'Nov 2004'],
    ['1890s', '1890-ті', '1890s'], ['about 1890s', 'бл. 1890-х', 'c. 1890s'], ['between 1900 and 1910', '1900–1910', '1900–1910'], ['in 1935', '1935', '1935'], ['before May 1914', 'до 05.1914', 'before May 1914'],
  ])('%s', (typed, kept, shown) => {
    const d = parseDate(typed)!;
    expect(d.text).toBe(kept);
    setLang('en');
    expect(dateText(d)).toBe(shown);
    // Показане можна ввести назад без втрат
    expect(parseDate(dateText(d))).toEqual(d);
    setLang('uk');
    expect(dateText(d)).toBe(kept);
  });
  it('нерозпізнане лишається як написано', () => {
    setLang('en');
    for (const s of ['before the war', 'spring 1961', 'перед війною']) expect(dateText(parseDate(s)!)).toBe(s);
    expect(parseDate('unknown')).toBeNull();
  });
});

describe('записи журналу й сталі написи', () => {
  it('журнал показуємо теперішньою мовою', () => {
    const l = act('added', 'Іван'), d = act('accepted', 'birth', 'Іван');
    expect([actText(l), actText(d), actText(act('main'))]).toEqual(['Додано: Іван', 'Прийнято: народження, Іван', 'Головну версію змінено']);
    setLang('en');
    expect([actText(l), actText(d), actText(act('main'))]).toEqual(['Added: Іван', 'Accepted: birth, Іван', 'Main version changed']);
  });
  it('старі журнали з готовим написом читаються як були', () => expect(actText('Додано: Іван')).toBe('Додано: Іван'));
  it('назву й джерело, які дав застосунок, перекладаємо, решту ні', () => {
    setLang('en');
    expect([stock('Родинне дерево'), stock('Моя родина'), stock('із ваших слів'), stock('від рідних або з документа'), stock('Рід Левченків'), stock('розповіла тітка'), stock('')]).toEqual(['Family tree', 'Family tree', 'from your own words', 'from relatives or a document', 'Рід Левченків', 'розповіла тітка', '']);
    setLang('uk');
    expect([stock('My family'), stock('Family tree'), stock('Smith family')]).toEqual(['Родинне дерево', 'Родинне дерево', 'Smith family']);
    expect([ownName('Family tree'), ownName('Smith family'), ownName()]).toEqual(['', 'Smith family', '']);
  });
});

describe('приклад англійською', () => {
  const tree = sampleTree('en'), was = sampleTree('uk');
  it('та сама родина: ті самі люди, зв’язки й дати', () => {
    expect(Object.keys(tree.persons)).toEqual(Object.keys(was.persons));
    expect(tree.links).toEqual(was.links);
    expect(Object.values(tree.claims).map((c) => c.date)).toEqual(Object.values(was.claims).map((c) => c.date));
  });
  it('кирилиця лишається тільки в цитатах і написанні з документа', () => {
    const show = structuredClone(tree) as typeof tree;
    for (const c of Object.values(show.citations)) delete c.quote;
    for (const c of Object.values(show.claims)) delete c.date;
    for (const p of Object.values(show.proposals)) for (const i of p.items) { i.quote = ''; delete i.name; delete i.seen; delete i.date; }
    expect(JSON.stringify(show).match(/[^"]*[а-яіїєґ][^"]*/gi) ?? []).toEqual([]);
  });
});
