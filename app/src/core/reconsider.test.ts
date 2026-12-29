import { describe, expect, it } from 'vitest';
import { sampleTree } from '../data/sample';
import { applyChangeSet, ConflictError, decide, preferClaim, type ChangeSet } from './changes';
import { reconsider } from './reconsider';
import { face, indexTree, mainClaim } from './tree';
import type { Tree } from './types';

const P = 'znakhidka-ivan-1908';
const start = () => { let tree = sampleTree(); const log: ChangeSet[] = []; return { get tree() { return tree; }, log, do(f: (t: Tree) => ChangeSet) { const c = f(tree); tree = applyChangeSet(tree, c); log.push(c); } }; };
const state = (t: Tree, i: string) => t.proposals[P]!.items.find((x) => x.id === i)!.state;

describe('Змінити рішення', () => {
  it('відхилене знову чекає', () => {
    const s = start(), was = s.tree;
    s.do((t) => decide(t, P, 'ivan-birth-1908', 'rejected', ''));
    s.do((t) => reconsider(t, s.log, P, 'ivan-birth-1908', ''));
    expect(s.tree).toEqual(was);
  });
  it('прийнята дата зникає, стара повертається, навіть якщо потім вирішили про інше', () => {
    const s = start(), was = s.tree;
    s.do((t) => decide(t, P, 'ivan-birth-1908', 'accepted', ''));
    s.do((t) => decide(t, P, 'motria-variant-1908', 'rejected', ''));
    expect(face(indexTree(s.tree), 'ivan').birth?.date?.text).toBe('24.09.1908');
    s.do((t) => reconsider(t, s.log, P, 'ivan-birth-1908', ''));
    expect(s.tree.claims).toEqual(was.claims);
    expect(s.tree.citations).toEqual(was.citations);
    expect([state(s.tree, 'ivan-birth-1908'), state(s.tree, 'motria-variant-1908')]).toEqual(['pending', 'rejected']);
  });
  it('другий прийнятий факт про ту саму людину лишає її підтвердженою', () => {
    const s = start();
    s.do((t) => decide(t, P, 'ivan-birth-1908', 'accepted', ''));
    s.do((t) => decide(t, P, 'ivan-variant-1908', 'accepted', ''));
    s.do((t) => reconsider(t, s.log, P, 'ivan-birth-1908', ''));
    expect(mainClaim(indexTree(s.tree), 'ivan', 'name')?.status).toBe('confirmed');
    expect(s.tree.materials['metryka-1908']!.people).toContain('ivan');
  });
  it('пізнішу правку дати не затирає', () => {
    const s = start();
    s.do((t) => decide(t, P, 'ivan-birth-1908', 'accepted', ''));
    s.do((t) => { const b = mainClaim(indexTree(t), 'ivan', 'birth')!; return { id: 'x', at: '', label: '', ops: [{ table: 'claims', id: b.id, before: b, after: { ...b, place: 'Інше село' } }] }; });
    expect(() => reconsider(s.tree, s.log, P, 'ivan-birth-1908', '')).toThrow(ConflictError);
  });
  it('вибір іншої головної версії не заважає змінити рішення', () => {
    const s = start(), was = s.tree;
    s.do((t) => decide(t, P, 'ivan-birth-1908', 'accepted', ''));
    const old = Object.values(s.tree.claims).find((c) => c.subject === 'ivan' && c.kind === 'birth' && !c.preferred)!;
    s.do((t) => preferClaim(t, old.id, ''));
    s.do((t) => reconsider(t, s.log, P, 'ivan-birth-1908', ''));
    expect(s.tree.claims).toEqual(was.claims);
  });
  it('без історії прибирає доказ і повертає стару версію головною', () => {
    const s = start();
    s.do((t) => decide(t, P, 'ivan-birth-1908', 'accepted', ''));
    s.do((t) => reconsider(t, [], P, 'ivan-birth-1908', ''));
    expect(face(indexTree(s.tree), 'ivan').birth?.date?.text).toBe('бл. 1910');
    expect(Object.values(s.tree.citations).some((c) => c.material === 'metryka-1908')).toBe(false);
  });
});
