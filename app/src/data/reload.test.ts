import { describe, expect, it } from 'vitest';
import { addRelative, decide, startTree, type PersonInput } from '../core/changes';
import { parseDate } from '../core/dates';
import type { Tree } from '../core/types';
import { MemoryRepository, type Slot, type TreeRepository } from './repository';
import { sampleTree } from './sample';
import { Store } from './store';

const who = (given: string, sex: PersonInput['sex'], p: Partial<PersonInput> = {}): PersonInput =>
  ({ sex, name: { given, surname: 'Гай' }, status: 'family', origin: 'розповіла мама', ...p });
const opened = async (repo: TreeRepository, slot: Slot, make?: () => Tree) => {
  const s = new Store();
  await s.init(repo);
  expect(await s.open(slot, make)).toBe(true);
  return s;
};
/** Повертає все назад і знову вперед, щоразу в щойно відкритій сторінці. */
async function backAndForth(repo: TreeRepository, slot: Slot, steps: Tree[]) {
  const last = steps.length - 1;
  for (let n = last - 1; n >= 0; n--) {
    const s = await opened(repo, slot);
    expect(s.undo()).toBeDefined();
    expect(s.state.open!.tree).toEqual(steps[n]);
    await s.flush();
  }
  for (let n = 1; n <= last; n++) {
    const s = await opened(repo, slot);
    expect(s.redo()).toBeDefined();
    expect(s.state.open!.tree).toEqual(steps[n]);
    await s.flush();
  }
}

describe('повернення після перезавантаження сторінки (E01-REQ-08, INV-6)', () => {
  it('приклад: прийняті знахідки повертаються й застосовуються знову', async () => {
    const repo = new MemoryRepository(), s = await opened(repo, 'example', sampleTree);
    const steps = [s.state.open!.tree];
    for (const i of s.state.open!.tree.proposals['znakhidka-ivan-1908']!.items) {
      s.commit(decide(s.state.open!.tree, 'znakhidka-ivan-1908', i.id, 'accepted', 'Прийнято'));
      steps.push(s.state.open!.tree);
    }
    await s.flush();
    await backAndForth(repo, 'example', steps);
  });

  it('своє дерево: додані родичі повертаються й застосовуються знову', async () => {
    const repo = new MemoryRepository(), s = await opened(repo, 'own', () => startTree(who('Оля', 'f', { living: true }), 'Моя родина'));
    const steps = [s.state.open!.tree], me = steps[0]!.me;
    const add = (kind: 'sibling' | 'mother' | 'father' | 'spouse', p: PersonInput) => {
      s.commit(addRelative(s.state.open!.tree, { kind, of: me }, p, 'Додано').change);
      steps.push(s.state.open!.tree);
    };
    add('sibling', who('Тарас', 'm'));
    add('mother', who('Ніна', 'f', { maiden: 'Лис', birth: parseDate('близько 1960'), birthPlace: 'Тиха Криниця', note: 'Вчителька' }));
    add('father', who('Іван', 'm', { death: parseDate('1999'), deathPlace: 'Заріченськ' }));
    add('spouse', who('Петро', 'm', { status: 'hypothesis' }));
    await s.flush();
    await backAndForth(repo, 'own', steps);
  });
});
