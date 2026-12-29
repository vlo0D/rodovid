import { ConflictError, same, type ChangeSet, type Op } from './changes';
import { newId } from './ids';
import type { Claim, Id, Material, Proposal, ProposalItem, TableName, Tree } from './types';

const plain = (x: unknown) => (x && typeof x === 'object' && 'preferred' in x ? { ...x, preferred: true } : x);
const stateIn = (p: Proposal | undefined, item: Id) => p?.items.find((i) => i.id === item)?.state;

/**
 * Скасовує одне рішення щодо знахідки, хоч би скільки змін було після нього:
 * факт знову чекає, а те, що він замінив, повертається. Пізніші правки не затирає.
 */
export function reconsider(tree: Tree, history: ChangeSet[], proposal: Id, item: Id, label: string): ChangeSet {
  const p = tree.proposals[proposal]!, i = p.items.find((x) => x.id === item)!;
  const items: ProposalItem[] = p.items.map((x) => (x.id === item ? { ...x, state: 'pending' } : x));
  const ops: Op[] = [{ table: 'proposals', id: proposal, before: p, after: { ...p, items } }];
  const done = (): ChangeSet => ({ id: newId(), label, at: new Date().toISOString(), ops });
  if (i.state !== 'accepted') return done();

  const others = p.items.some((x) => x.id !== item && x.state === 'accepted' && x.person === i.person);
  const now = <T>(table: TableName, id: Id) => (tree[table] as Record<Id, unknown>)[id] as T | undefined;
  const made = [...history].reverse().find((c) => c.ops.some((o) => o.table === 'proposals' && o.id === proposal
    && stateIn(o.after as Proposal, item) === 'accepted' && stateIn(o.before as Proposal, item) !== 'accepted'));
  if (made) {
    for (const o of made.ops) {
      if (o.table === 'proposals') continue;
      // Ім'я й матеріал тримає ще й інший прийнятий факт про цю людину
      if (others && (o.table === 'materials' || (o.table === 'claims' && (o.before as Claim | undefined)?.kind === 'name'))) continue;
      const cur = now(o.table, o.id);
      if (o.table === 'materials') { const m = cur as Material | undefined; if (m) ops.push({ table: o.table, id: o.id, before: m, after: { ...m, people: m.people.filter((x) => x !== i.person) } }); continue; }
      // Котра версія головна, могли вибрати й пізніше: це не заважає
      if (!same(plain(cur), plain(o.after))) throw new ConflictError(o);
      ops.push({ table: o.table, id: o.id, before: cur as Op['before'], after: o.before });
    }
    return done();
  }
  // Історія вже не пам'ятає рішення: прибираємо доказ і факт, який лише на ньому тримався
  for (const c of Object.values(tree.citations)) {
    const x = tree.claims[c.claim];
    if (c.material !== p.material || c.quote !== i.quote || x?.subject !== i.person || x.kind !== i.kind) continue;
    ops.push({ table: 'citations', id: c.id, before: c, after: undefined });
    if (Object.values(tree.citations).some((y) => y.id !== c.id && y.claim === x.id)) continue;
    ops.push({ table: 'claims', id: x.id, before: x, after: undefined });
    const next = Object.values(tree.claims).find((y) => y.subject === x.subject && y.kind === x.kind && y.id !== x.id);
    if (x.preferred && next && !next.preferred) ops.push({ table: 'claims', id: next.id, before: next, after: { ...next, preferred: true } });
  }
  return done();
}
