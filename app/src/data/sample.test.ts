import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { applyChangeSet, currentText, decide, invert, isStale, rival } from '../core/changes';
import { around, check } from '../core/checks';
import { parseDate } from '../core/dates';
import { childrenOfUnion, claimsOf, face, fullName, indexTree, mainClaim, mainParents, siblings, unions } from '../core/tree';
import type { Tree } from '../core/types';
import { SAMPLE_SIZE, SampleScan } from '../ui/SampleScan';
import { sampleTree } from './sample';
import { readTree } from './schema';

const tree = sampleTree();
const ix = indexTree(tree);
const find = Object.values(tree.proposals)[0]!;
const all = <T>(t: Record<string, T>) => Object.values(t);
const drawing = (name: string, p: Partial<Parameters<typeof SampleScan>[0]> = {}) => renderToStaticMarkup(createElement(SampleScan, { name, ...p }));
/** Лише написане на малюнку: слова без знаків довкола. */
const words = (s: string) => s.replace(/<[^>]+>/g, ' ').split(/[\s,.…:·]+/).filter(Boolean);

describe('приклад родини', () => {
  it('проходить перевірку файла й щоразу однаковий', () => {
    expect(readTree(JSON.parse(JSON.stringify(tree)))).toEqual(tree);
    expect(sampleTree()).toEqual(tree);
  });

  it('має 28 людей, і кожна людина має ім’я', () => {
    expect(all(tree.persons)).toHaveLength(28);
    for (const id of Object.keys(tree.persons)) expect(fullName(face(ix, id).name), id).not.toBe('');
    expect(fullName(face(ix, tree.me).name)).toBe('Гончаренко Олена Андріївна');
  });

  it('не має посилань у нікуди', () => {
    for (const [table, rows] of Object.entries({ persons: tree.persons, unions: tree.unions, links: tree.links, claims: tree.claims, materials: tree.materials, citations: tree.citations, proposals: tree.proposals }))
      for (const [key, row] of Object.entries(rows)) expect(row.id, `${table}/${key}`).toBe(key);
    const person = (id: string) => expect(tree.persons[id], id).toBeDefined();
    person(tree.me);
    for (const u of all(tree.unions)) u.partners.forEach(person);
    for (const l of all(tree.links)) {
      person(l.child);
      if (l.parent) { person(l.parent); expect(tree.unions[l.union]?.partners).toContain(l.parent); }
      expect(tree.unions[l.union], l.id).toBeDefined();
    }
    for (const c of all(tree.claims)) expect(tree.persons[c.subject] ?? tree.unions[c.subject], c.id).toBeDefined();
    for (const c of all(tree.citations)) { expect(tree.claims[c.claim], c.id).toBeDefined(); expect(tree.materials[c.material], c.id).toBeDefined(); }
    for (const m of all(tree.materials)) m.people.forEach(person);
    for (const p of all(tree.proposals)) { expect(tree.materials[p.material]).toBeDefined(); p.items.forEach((i) => person(i.person)); }
  });

  it('має другий шлюб діда Василя з двома дітьми', () => {
    const [first, second] = unions(ix, 'vasyl');
    expect(childrenOfUnion(ix, first!.id).sort()).toEqual(['iryna', 'oksana']);
    expect(childrenOfUnion(ix, second!.id).sort()).toEqual(['oleh', 'svitlana']);
    expect(siblings(ix, 'iryna')).toEqual([{ id: 'oksana' }, { id: 'oleh', half: 'father' }, { id: 'svitlana', half: 'father' }]);
    expect(mainParents(ix, 'hanna').map((l) => l.parent)).toEqual(['semen']);
  });

  it('каже «підтверджено» лише там, де є цитата, а решта знає, звідки взялася', () => {
    for (const c of all(tree.claims)) {
      expect(!!ix.citations.get(c.id)?.length, c.id).toBe(c.status === 'confirmed');
      if (c.status !== 'confirmed') expect(c.origin, c.id).toBeTruthy();
    }
    const used = new Set(all(tree.claims).map((c) => c.status));
    for (const s of ['confirmed', 'family', 'candidate', 'hypothesis'] as const) expect(used).toContain(s);
  });

  it('має зрозумілі дати й не викликає застережень', () => {
    for (const c of all(tree.claims)) if (c.date) expect(c.date.from ?? c.date.to, c.id).toBeDefined();
    for (const id of Object.keys(tree.persons)) {
      const f = face(ix, id);
      expect(check(ix, { birth: f.birth?.date, death: f.death?.date, living: f.person.living }, around(ix, id)), id).toEqual([]);
    }
  });

  it('має лише вигадані прізвища (INV-10)', () => {
    const invented = ['Гончаренк', 'Ганчаренк', 'Вербицьк', 'Мельник', 'Литвин', 'Савчук', 'Кравець', 'Бойко', 'Дяченк', 'Коваль', 'Бондар', 'Гайдай'];
    const known = (w: string) => invented.some((s) => w.startsWith(s));
    const names = [...all(tree.claims), ...find.items].flatMap((x) => x.name?.surname ?? []);
    expect(names.filter((n) => !known(n))).toEqual([]);
    // У текстах і на малюнках: кожне слово з великої літери, схоже на прізвище
    const text = `${JSON.stringify(tree)} ${Object.keys(SAMPLE_SIZE).map((n) => drawing(n).replace(/<[^>]+>/g, ' ')).join(' ')}`;
    const alike = (text.match(/\p{Lu}[\p{Ll}’']{3,}/gu) ?? []).filter((w) => /(енк|[сц]ьк|ч[иу]к|ник|[ую]к$|[аеія]к$|ко$|[іи]н$|[оеє]в$|ний$)/.test(w));
    expect(alike.length).toBeGreaterThan(20);
    expect([...new Set(alike.filter((w) => !known(w) && !['Вигаданий', 'Похований', 'Батько', 'Кам’яний', 'Заріченськ'].includes(w)))]).toEqual([]);
  });
});

describe('знахідка', () => {
  const item = (kind: string, person: string) => find.items.find((i) => i.kind === kind && i.person === person)!;
  const birth = item('birth', 'ivan');

  it('одна, з трьох фактів, і дерево відтоді не змінилося', () => {
    expect(all(tree.proposals)).toHaveLength(1);
    expect(find.items.map((i) => i.sure)).toEqual(['high', 'high', 'low']);
    expect(birth.seen).toBe(currentText(ix, birth));
    for (const i of find.items) { expect(i.state).toBe('pending'); expect(isStale(ix, i)).toBe(false); }
    expect(rival(ix, birth)?.date?.text).toBe('бл. 1910');
    expect(tree.materials[find.material]).toMatchObject({ checked: false, people: [] });
  });

  it.each([true, false])('приймається по одному факту й повертається назад (дата з запису головна: %s)', (main) => {
    const steps: Tree[] = [tree], sets = [];
    for (const i of find.items) {
      const cs = decide(steps.at(-1)!, find.id, i.id, 'accepted', 'Прийнято', main);
      sets.push(cs);
      const next = applyChangeSet(steps.at(-1)!, cs);
      expect(readTree(next)).toEqual(next);
      steps.push(next);
    }
    const done = indexTree(steps.at(-1)!);
    expect(done.tree.proposals[find.id]!.items.every((i) => i.state === 'accepted')).toBe(true);
    expect(mainClaim(done, 'ivan', 'birth')?.date?.text).toBe(main ? '24.09.1908' : 'бл. 1910');
    expect(claimsOf(done, 'ivan', 'birth')).toHaveLength(2);
    expect(claimsOf(done, 'ivan', 'variant').map((c) => fullName(c.name!))).toEqual(['Ганчаренко Іоаннъ']);
    expect(claimsOf(done, 'motria', 'variant').map((c) => fullName(c.name!))).toEqual(['Матрона Данилівна']);
    for (const id of ['ivan', 'motria']) { expect(face(ix, id).status).toBe('family'); expect(face(done, id).status).toBe('confirmed'); }
    expect(done.tree.materials[find.material]!.people).toEqual(['ivan', 'motria']);

    let back = steps.at(-1)!;
    for (let n = sets.length - 1; n >= 0; n--) { back = applyChangeSet(back, invert(sets[n]!)); expect(back).toEqual(steps[n]); }
    expect(back).toEqual(tree);
  });

  it('факт можна відхилити, і дерево не зміниться', () => {
    const next = applyChangeSet(tree, decide(tree, find.id, birth.id, 'rejected', 'Відхилено'));
    expect(next.claims).toEqual(tree.claims);
    expect(next.materials).toEqual(tree.materials);
  });

  it('дата записана за старим календарем', () => {
    expect(birth.date).toEqual({ ...parseDate('24.09.1908'), calendar: 'julian' });
  });
});

describe('малюнки документів', () => {
  it('є для кожного матеріалу, і кожен підписаний як вигаданий', () => {
    const names = all(tree.materials).map((m) => (m.file?.kind === 'sample' ? m.file.name : ''));
    expect([...names].sort()).toEqual(Object.keys(SAMPLE_SIZE).sort());
    for (const n of names) {
      expect(drawing(n)).toContain('>Вигаданий документ для показу<');
      expect(drawing(n)).toMatch(/role="img" aria-label="Документ: [^"]+"/);
    }
  });

  it('мають на собі слова кожної цитати', () => {
    const quotes = [...all(tree.citations).map((c) => [c.material, c.quote!] as const), ...find.items.map((i) => [find.material, i.quote] as const)];
    for (const [material, quote] of quotes) {
      const has = new Set(words(drawing(material)));
      for (const w of words(quote)) expect(has, `${material}: ${quote}`).toContain(w);
    }
    // лише літери, які є в шрифті рукопису: без ятя
    for (const i of find.items) expect(i.quote).toMatch(/^[\u0400-\u045f\d\s.,…]+$/);
  });

  it('рамка лежить у межах малюнка, а шматок теж підписаний', () => {
    const { w, h } = SAMPLE_SIZE[find.material]!;
    for (const { region } of find.items) {
      const r = region!;
      expect(Math.min(r.x, r.y, r.w, r.h)).toBeGreaterThan(0);
      expect(Math.max(r.x + r.w, r.y + r.h)).toBeLessThan(1);
      const svg = drawing(find.material, { region: r, crop: true });
      const [x, y, vw, vh] = /viewBox="([^"]+)"/.exec(svg)![1]!.split(' ').map(Number) as [number, number, number, number];
      expect(x).toBeLessThanOrEqual(r.x * w); expect(y).toBeLessThanOrEqual(r.y * h);
      expect(x + vw).toBeGreaterThanOrEqual((r.x + r.w) * w); expect(y + vh).toBeGreaterThanOrEqual((r.y + r.h) * h);
      // рукопис заввишки 30 точок лишається читабельним на ширині 340 px
      expect((30 * 340) / vw).toBeGreaterThan(17);
      expect(svg.match(/>Вигаданий документ для показу</g)).toHaveLength(2);
    }
  });

  it('невідома назва не ламає екран', () => { expect(drawing('nema')).toBe(''); });
});
