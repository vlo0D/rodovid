import { mainParents, siblings, unions, partnerIn, children, childrenOfUnion, claimsOf, isLiving, type Index } from './tree';
import type { Id, ParentLink, Sex } from './types';

type Step = 'spouse' | 'parent' | 'child' | 'sibling';

/**
 * Спорідненість як структура, без слів: слова дає словник мови (AD-14).
 * up — скільки поколінь угору до спільного предка, down — скільки вниз.
 */
export type Kin =
  | { type: 'me'; id: Id }
  | { type: 'blood'; id: Id; up: number; down: number; sex: Sex; half?: 'father' | 'mother' | 'parent'; /** Предок-брат чи сестра якого це (для «брат діда»), або мамин/татів бік. */ line: Id[] }
  /** link — для step: 'parent', коли батьки не рідні, а прийомні чи вітчим із мачухою. */
  | { type: 'marriage'; id: Id; sex: Sex; step: Step; of: Kin; link?: 'adopted' | 'step' }
  | { type: 'none'; id: Id };

export interface Place {
  kin: Kin;
  /** Предок, у картці якого показуємо цю людину. */
  host: Id;
  /** Що розкрити в картці, щоб людину було видно. Далекої рідні через шлюб на дереві немає: для неї це шлях до найближчого родича. */
  open: string[];
}
/** Ключі розкриття: брати предка, шлюби й діти людини. */
export const sibsKey = (id: Id) => `s:${id}`;
export const famKey = (id: Id) => `f:${id}`;
export const unionKeyOf = (id: Id) => `u:${id}`;

export interface Kinship { place: Map<Id, Place>; path: Map<Id, Id[]>; depth: number }

/** Обходить усе дерево один раз і каже про кожного, ким він доводиться «мені» і де його видно. me — від кого дивимося, коли дерево побудоване від іншої людини. */
export function kinship(ix: Index, me: Id = ix.tree.me): Kinship {
  const sex = (id: Id): Sex => ix.tree.persons[id]?.sex ?? 'u';
  const place = new Map<Id, Place>();
  const path = new Map<Id, Id[]>([[me, [me]]]);

  // Предки: перший знайдений шлях найкоротший
  place.set(me, { kin: { type: 'me', id: me }, host: me, open: [] });
  let depth = 0;
  for (let row = [me]; row.length;) {
    const next: Id[] = [];
    for (const p of row) for (const l of mainParents(ix, p)) {
      const id = l.parent!;
      if (path.has(id)) continue;
      const line = [...path.get(p)!, id];
      path.set(id, line);
      depth = Math.max(depth, line.length - 1);
      place.set(id, { kin: { type: 'blood', id, up: line.length - 1, down: 0, sex: sex(id), line }, host: id, open: [] });
      next.push(id);
    }
    row = next;
  }
  const anc = [...path.keys()];
  const add = (id: Id, p: Place) => { if (place.has(id)) return false; place.set(id, p); return true; };

  /** Рідня через шлюб, чий рядок у картці можна розгорнути. */
  const rows = new Set<Id>();
  // Нащадки людини всередині картки предка host
  const descend = (id: Id, kin: Extract<Kin, { type: 'blood' | 'me' }>, host: Id, open: string[]) => {
    const inside = id === host ? open : [...open, famKey(id)];
    for (const u of unions(ix, id)) {
      const mate = partnerIn(u, id);
      if (mate && add(mate, { kin: { type: 'marriage', id: mate, sex: sex(mate), step: 'spouse', of: kin }, host, open: inside }) && id === host) rows.add(mate);
    }
    for (const c of children(ix, id)) {
      if (place.has(c)) continue;
      const k = kin.type === 'me'
        ? { type: 'blood' as const, id: c, up: 0, down: 1, sex: sex(c), line: [me] }
        : { type: 'blood' as const, id: c, up: kin.up, down: kin.down + 1, sex: sex(c), line: kin.line, ...(kin.up > 0 && kin.down === 0 ? { half: halfOf(kin.id) } : {}) };
      let at = { host, open: inside };
      if (id === host) {
        const u = ix.childLinks.get(id)!.find((l) => l.child === c)!.union;
        // Сім'ю, від якої лінія йде до «мене», картка не повторює: ці діти — серед братів і сестер
        const near = childrenOfUnion(ix, u).find((x) => path.has(x));
        at = near ? { host: near, open: [sibsKey(near)] } : { host, open: [...open, unionKeyOf(u)] };
      }
      add(c, { kin: k, ...at });
      descend(c, k, at.host, at.open);
    }
  };
  /** Діти предка від іншого шлюбу — зведені до тієї дитини, через яку він наш предок. */
  const halfOf = (parent: Id) => ({ m: 'father', f: 'mother', u: 'parent' } as const)[sex(parent)];

  // Від близьких до далеких: дружина, яка ще й двоюрідна сестра, — передусім дружина
  for (let up = 1; up <= depth + 1; up++) {
    const row = anc.filter((a) => path.get(a)!.length === up);
    for (const a of row) descend(a, place.get(a)!.kin as Extract<Kin, { type: 'blood' | 'me' }>, a, []);
    for (const a of row) for (const s of siblings(ix, a)) {
      if (s.half) continue; // зведених показує картка спільного батька чи матері
      const k = { type: 'blood' as const, id: s.id, up, down: 1, sex: sex(s.id), line: path.get(a)! };
      if (add(s.id, { kin: k, host: a, open: [sibsKey(a)] })) descend(s.id, k, a, [sibsKey(a)]);
    }
  }

  // Усі інші: прийомні батьки й родичі через шлюб. Додані тут потрапляють у цей самий обхід
  for (const [id, from] of place) {
    const via = (x: Id, step: Step, link: ParentLink['type'] = 'birth') => {
      const inside = rows.has(id) && (step === 'spouse' || step === 'child');
      const kin: Kin = { type: 'marriage', id: x, sex: sex(x), step, of: from.kin, ...(link === 'birth' ? {} : { link }) };
      if (add(x, { kin, host: from.host, open: inside ? [...from.open, famKey(id)] : from.open }) && inside && step === 'child') rows.add(x);
    };
    for (const l of ix.parents.get(id) ?? []) via(l.parent!, 'parent', l.type);
    if (from.kin.type !== 'marriage') continue;
    for (const u of unions(ix, id)) { const m = partnerIn(u, id); if (m) via(m, 'spouse'); }
    for (const c of children(ix, id)) via(c, 'child');
    for (const s of siblings(ix, id)) via(s.id, 'sibling');
  }
  for (const id of Object.keys(ix.tree.persons)) add(id, { kin: { type: 'none', id }, host: me, open: [] });
  return { place, path, depth };
}

/** Кого запропонувати на «Хто ви?»: себе й близьку рідню, про чию смерть нічого не відомо. Записи з архівів сюди не йдуть. */
export function readers(ix: Index, { place }: Kinship, limit = 10): Id[] {
  const near = (k: Kin): boolean => k.type === 'me' || (k.type === 'blood' ? k.up <= 2 && k.down <= 2 : k.type === 'marriage' && k.step === 'spouse' && near(k.of));
  return [...place].filter(([id, p]) => near(p.kin) && isLiving(ix, id) && !claimsOf(ix, id, 'death').length).map(([id]) => id).slice(0, limit);
}
