import { describe, expect, it } from 'vitest';
import { around, aroundNew, check, type Draft } from './checks';
import { parseDate } from './dates';
import { build, stressFamily } from './fixtures';
import { face, indexTree } from './tree';

const now = 2026;
const d = (birth?: string, death?: string, living?: boolean): Draft => ({ birth: birth ? parseDate(birth) : null, death: death ? parseDate(death) : null, living });
const codes = (ix: ReturnType<typeof indexTree>, x: Draft, a = { parents: [] as string[], children: [] as string[] }) => check(ix, x, a, now).map((w) => w.code);

describe('застереження, а не заборони (D-8, E01-REQ-06)', () => {
  const b = build('me');
  b.person('me', 'f', 'me', { birth: '1990' });
  b.person('mama', 'f', 'mama', { birth: '1960', death: '2000' });
  b.person('tato', 'm', 'tato', { birth: '1955', death: '1999' });
  b.family('u', ['tato', 'mama'], ['me']);
  const ix = indexTree(b.tree);

  it('власні дати', () => {
    expect(codes(ix, d('1950', '1940'))).toEqual(['death-before-birth']);
    expect(codes(ix, d('1950', '1950'))).toEqual([]);
    expect(codes(ix, d('1800', '1950'))).toEqual(['very-old']);
    expect(codes(ix, d('1890', undefined, true))).toEqual(['very-old']);
    expect(codes(ix, d('1890'))).toEqual([]);
    expect(codes(ix, d('2150'))).toEqual(['born-in-future']);
  });
  it('неточні дати не викликають зайвих застережень', () => {
    expect(codes(ix, d('близько 1950', '1947'))).toEqual([]);
    expect(codes(ix, d('перед війною', '1940'))).toEqual([]);
    expect(codes(ix, d('1950', 'після 1940'))).toEqual([]);
    expect(codes(ix, d())).toEqual([]);
  });
  it('мати, старша за дитину на 8 років', () => {
    expect(check(ix, d('1968'), { parents: ['mama'], children: [] }, now)).toEqual([{ code: 'parent-too-young', age: 8 }]);
    expect(codes(ix, d('1982'), { parents: [], children: ['me'] })).toEqual(['parent-too-young']);
  });
  it('дитина після смерті батьків: батькові можна рік, матері — ні', () => {
    expect(codes(ix, d('2000'), { parents: ['tato'], children: [] })).toEqual([]);
    expect(codes(ix, d('2001'), { parents: ['tato'], children: [] })).toEqual(['born-after-parent-death']);
    expect(codes(ix, d('2001'), { parents: ['mama'], children: [] })).toEqual(['born-after-parent-death']);
    expect(codes(ix, d('1950', '1980'), { parents: [], children: ['me'] })).toEqual(['born-after-parent-death']);
  });
  it('пізнє батьківство звичне для чоловіка, а для жінки ні', () => {
    expect(codes(ix, d('1920'), aroundNew(ix, 'father', 'me'))).toEqual([]);
    expect(codes(ix, d('1920'), aroundNew(ix, 'mother', 'me'))).toEqual(['parent-too-old']);
    expect(codes(ix, d('2025'), { parents: ['tato'], children: [] })).toEqual(['born-after-parent-death']);
  });
  it('однакове застереження показуємо раз', () => {
    expect(codes(ix, d('1965'), { parents: ['tato', 'mama'], children: [] })).toEqual(['parent-too-young']);
  });
  it('сусіди нового родича', () => {
    expect(aroundNew(ix, 'father', 'me')).toMatchObject({ parents: [], children: ['me'] });
    expect(aroundNew(ix, 'father', 'tato')).toMatchObject({ parents: [], children: ['tato'] });
    expect(aroundNew(ix, 'child', 'mama', 'u')).toMatchObject({ parents: ['tato', 'mama'], children: [] });
    expect(aroundNew(ix, 'child', 'mama')).toMatchObject({ parents: ['mama'], children: [] });
    expect(aroundNew(ix, 'sibling', 'me')).toMatchObject({ parents: ['tato', 'mama'], children: [] });
    expect(aroundNew(ix, 'spouse', 'me')).toMatchObject({ parents: [], children: [] });
    expect(around(ix, 'mama')).toMatchObject({ parents: [], children: ['me'] });
  });
  it('важка родина без зайвих застережень', () => {
    const i = indexTree(stressFamily());
    for (const id of Object.keys(i.tree.persons)) {
      const f = face(i, id);
      expect(check(i, { birth: f.birth?.date, death: f.death?.date, living: f.person.living }, around(i, id), now), id).toEqual([]);
    }
  });
});
