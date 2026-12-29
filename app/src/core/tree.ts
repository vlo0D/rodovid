import { sortKey, year, yearTo } from './dates';
import { distance, norm } from './text';
import type { Claim, ClaimKind, Citation, Id, Material, Name, ParentLink, Person, Proposal, Tree, Union } from './types';

export const REJECTED = 'rejected';

/** Готові до читання зв'язки. Перераховується після кожної зміни дерева. */
export interface Index {
  tree: Tree;
  parents: Map<Id, ParentLink[]>;
  childLinks: Map<Id, ParentLink[]>;
  unionLinks: Map<Id, ParentLink[]>;
  /** Зв'язки дітей, чиїх батьків ще не знаємо. */
  orphanLinks: Map<Id, ParentLink[]>;
  unionsOf: Map<Id, Union[]>;
  claims: Map<Id, Claim[]>;
  citations: Map<Id, Citation[]>;
  materialsOf: Map<Id, Material[]>;
}

const push = <V>(m: Map<Id, V[]>, k: Id, v: V) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };

export function indexTree(tree: Tree): Index {
  const ix: Index = {
    tree, parents: new Map(), childLinks: new Map(), unionLinks: new Map(), orphanLinks: new Map(), unionsOf: new Map(),
    claims: new Map(), citations: new Map(), materialsOf: new Map(),
  };
  for (const c of Object.values(tree.claims)) push(ix.claims, c.subject, c);
  for (const c of Object.values(tree.citations)) push(ix.citations, c.claim, c);
  // За номером, а не за порядком у сховищі: він міняється після повернення змін (AD-12)
  for (const l of Object.values(tree.links).sort((a, b) => cmp(a.id, b.id))) {
    push(ix.unionLinks, l.union, l);
    if (l.status === REJECTED) continue;
    if (l.parent) { push(ix.parents, l.child, l); push(ix.childLinks, l.parent, l); } else push(ix.orphanLinks, l.child, l);
  }
  for (const u of Object.values(tree.unions)) for (const p of u.partners) push(ix.unionsOf, p, u);
  for (const m of Object.values(tree.materials)) for (const p of m.people) push(ix.materialsOf, p, m);
  for (const [k, list] of ix.unionsOf) ix.unionsOf.set(k, list.sort((a, b) => cmp(unionKey(ix, a), unionKey(ix, b))));
  return ix;
}
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// ---------- факти ----------
export function claimsOf(ix: Index, subject: Id, kind: ClaimKind): Claim[] {
  return (ix.claims.get(subject) ?? []).filter((c) => c.kind === kind)
    .sort((a, b) => Number(b.preferred) - Number(a.preferred) || cmp(a.id, b.id));
}
export const mainClaim = (ix: Index, subject: Id, kind: ClaimKind): Claim | undefined =>
  claimsOf(ix, subject, kind).find((c) => c.status !== REJECTED);

export interface Face {
  id: Id;
  person: Person;
  name: Name;
  maiden?: string;
  birth?: Claim;
  death?: Claim;
  /** Наскільки доведено, що ця людина — з нашої родини. */
  status: Claim['status'];
}
export function face(ix: Index, id: Id): Face {
  const n = mainClaim(ix, id, 'name') ?? claimsOf(ix, id, 'name')[0]; // відхилена людина лишається з іменем
  const maiden = mainClaim(ix, id, 'maiden')?.name?.surname, name = n?.name ?? {};
  return {
    // Прізвища після шлюбу не знаємо або його й немає: називаємо за дівочим
    id, person: ix.tree.persons[id]!, name: maiden && !name.surname ? { ...name, surname: maiden } : name, maiden,
    birth: mainClaim(ix, id, 'birth'), death: mainClaim(ix, id, 'death'), status: n?.status ?? 'hypothesis',
  };
}
/** Дівоче прізвище, якщо воно інше за теперішнє. */
export const bornAs = (f: Face) => (f.maiden !== f.name.surname ? f.maiden : undefined);
export const fullName = (n: Name) => [n.surname, n.given, n.patronymic].filter(Boolean).join(' ');
export const birthYear = (ix: Index, id: Id) => year(mainClaim(ix, id, 'birth')?.date);
export const deathYear = (ix: Index, id: Id) => year(mainClaim(ix, id, 'death')?.date);

const proven = (x: { status: Claim['status'] }) => x.status === 'confirmed' || x.status === 'family';
/** Молодший за 12 років не має дітей і шлюбу; мати народжує до 60, батько — до 100. */
const GROWN = 12, MOTHER = 60, FATHER = 100;
const limits = new WeakMap<Index, Map<Id, number>>();
/** Найпізніший рік, коли людина могла народитися: з її дати, а без неї — з доведених дат рідних. */
function bornBy(ix: Index, id: Id): number | undefined {
  let y = limits.get(ix);
  if (!y) limits.set(ix, y = birthLimits(ix));
  return y.get(id);
}
function birthLimits(ix: Index): Map<Id, number> {
  const own = new Map<Id, number>();
  for (const id of Object.keys(ix.tree.persons)) { const t = yearTo(mainClaim(ix, id, 'birth')?.date); if (t !== undefined) own.set(id, t); }
  const y = new Map(own);
  const atMost = (id: Id, from: number | undefined, add: number) => {
    if (from === undefined || own.has(id) || from + add >= (y.get(id) ?? Infinity)) return false;
    y.set(id, from + add);
    return true;
  };
  const provenYear = (id: Id, kind: ClaimKind) => yearTo(claimsOf(ix, id, kind).find(proven)?.date);
  for (const u of Object.values(ix.tree.unions)) if (proven(u)) for (const p of u.partners) atMost(p, provenYear(u.id, 'marriage'), -GROWN);
  const links = Object.values(ix.tree.links).filter((l) => l.parent && l.type === 'birth' && proven(l));
  for (const l of links) atMost(l.child, provenYear(l.parent!, 'death'), 1);
  for (let round = 0, moved = true; moved; round++) {
    if (round > 200) return own; // коло в даних: рідні нічого не доводять
    moved = false;
    for (const l of links) {
      if (atMost(l.parent!, y.get(l.child), -GROWN)) moved = true;
      if (atMost(l.child, y.get(l.parent!), ix.tree.persons[l.parent!]?.sex === 'f' ? MOTHER : FATHER)) moved = true;
    }
  }
  return y;
}
/** INV-4: доки смерть не доведено, людина жива, якщо їй могло не бути 110 років або вік невідомий. */
export function isLiving(ix: Index, id: Id, now = new Date().getFullYear()): boolean {
  const p = ix.tree.persons[id];
  if (!p || p.living === false || claimsOf(ix, id, 'death').some(proven)) return false;
  if (p.living) return true;
  const born = bornBy(ix, id);
  return born === undefined || now - born <= 110; // народжений наприкінці року ще не має 110
}

// ---------- родина ----------
const birthKey = (ix: Index, id: Id) => sortKey(mainClaim(ix, id, 'birth')?.date);
export const byBirth = (ix: Index, ids: Id[]) =>
  [...ids].sort((a, b) => cmp(birthKey(ix, a), birthKey(ix, b)) || cmp(a, b));

function unionKey(ix: Index, u: Union): string {
  const m = mainClaim(ix, u.id, 'marriage')?.date;
  if (m?.from || m?.to) return sortKey(m) + u.id;
  const kids = childrenOfUnion(ix, u.id).map((c) => birthKey(ix, c)).sort();
  return (kids[0] ?? '9999-99-99') + u.id;
}
export const childrenOfUnion = (ix: Index, u: Id): Id[] =>
  [...new Set((ix.unionLinks.get(u) ?? []).filter((l) => l.status !== REJECTED).map((l) => l.child))];
export const partnerIn = (u: Union, id: Id): Id | undefined => u.partners.find((p) => p !== id);
export const unions = (ix: Index, id: Id): Union[] => ix.unionsOf.get(id) ?? [];
export const children = (ix: Index, id: Id): Id[] => byBirth(ix, [...new Set((ix.childLinks.get(id) ?? []).map((l) => l.child))]);

const TRUST: Claim['status'][] = ['confirmed', 'family', 'candidate', 'hypothesis'];
/** Рідні батьки; якщо їх не знаємо — прийомні. Коли їх записано більше, головна найпевніша пара. Батько перший, потім мати. */
export function mainParents(ix: Index, id: Id): ParentLink[] {
  const all = ix.parents.get(id) ?? [];
  const birth = all.filter((l) => l.type === 'birth');
  // Одна рідна мати, а її партнер чи партнерка всиновили дитину — батьки обоє
  const both = birth.length === 1 ? all.filter((l) => l.type === 'adopted' && l.union === birth[0]!.union) : [];
  const use = birth.length ? [...birth, ...both] : all;
  const sure = [...use].sort((a, b) => TRUST.indexOf(a.status) - TRUST.indexOf(b.status) || cmp(a.id, b.id));
  const pair = sure.filter((l, i) => sure.findIndex((x) => x.parent === l.parent) === i)
    .sort((a, b) => Number(b.union === sure[0]!.union) - Number(a.union === sure[0]!.union)).slice(0, 2);
  const w = (l: ParentLink) => ({ m: 0, u: 1, f: 2 })[ix.tree.persons[l.parent!]?.sex ?? 'u'];
  return pair.sort((a, b) => w(a) - w(b) || cmp(a.id, b.id));
}
export const otherParents = (ix: Index, id: Id): ParentLink[] => {
  const main = new Set(mainParents(ix, id).map((l) => l.parent));
  return (ix.parents.get(id) ?? []).filter((l) => !main.has(l.parent));
};
/** Сімейна група, у якій людина — дитина (за головними батьками). */
export function homeUnion(ix: Index, id: Id): Union | undefined {
  const l = mainParents(ix, id)[0] ?? ix.orphanLinks.get(id)?.[0];
  return l && ix.tree.unions[l.union];
}

export interface Sibling { id: Id; half?: 'father' | 'mother' | 'parent' }
/** Брати й сестри, зокрема зведені: ті, хто з іншої сім'ї і має лише одного спільного з нами батька чи матір. */
export function siblings(ix: Index, id: Id): Sibling[] {
  const mine = mainParents(ix, id).map((l) => l.parent!);
  const out = new Map<Id, Sibling>();
  const home = homeUnion(ix, id);
  if (home) for (const c of childrenOfUnion(ix, home.id)) if (c !== id) out.set(c, { id: c });
  for (const p of mine)
    for (const c of children(ix, p)) {
      if (c === id || out.has(c)) continue;
      const his = mainParents(ix, c).map((l) => l.parent!);
      if (!his.includes(p)) continue; // прийомні
      const same = mine.filter((x) => his.includes(x)).length;
      const half = same < 2;
      const sex = ix.tree.persons[p]!.sex;
      out.set(c, half ? { id: c, half: sex === 'm' ? 'father' : sex === 'f' ? 'mother' : 'parent' } : { id: c });
    }
  const order = byBirth(ix, [...out.keys()]);
  return order.map((k) => out.get(k)!);
}

/** Усі предки з поколінням; кожен обхід пам'ятає відвідане (D-2). */
export function ancestors(ix: Index, id: Id): Map<Id, number> {
  const seen = new Map<Id, number>([[id, 0]]);
  let row = [id];
  for (let g = 1; row.length; g++) {
    const next: Id[] = [];
    for (const p of row) for (const l of ix.parents.get(p) ?? []) if (!seen.has(l.parent!)) { seen.set(l.parent!, g); next.push(l.parent!); }
    row = next;
  }
  return seen;
}
/** Чи стане людина власним предком (D-1). */
export const wouldLoop = (ix: Index, child: Id, parent: Id) => child === parent || ancestors(ix, parent).has(child);

/** Чи є в дереві коло «власний предок», хоч би хто його створив (D-1, D-2). */
export function hasLoop(ix: Index): boolean {
  const done = new Set<Id>();
  const climb = (id: Id, below: Set<Id>): boolean => {
    if (below.has(id)) return true;
    if (done.has(id)) return false;
    below.add(id);
    const loop = (ix.parents.get(id) ?? []).some((l) => climb(l.parent!, below));
    below.delete(id); done.add(id);
    return loop;
  };
  return Object.keys(ix.tree.persons).some((id) => climb(id, new Set()));
}

// ---------- пошук ----------
export function allNames(ix: Index, id: Id): string {
  return norm((ix.claims.get(id) ?? []).filter((c) => c.name).map((c) => fullName(c.name!)).join(' '));
}
export function search(ix: Index, q: string, limit = 50): Id[] {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return [];
  const hits: [number, Id][] = [];
  for (const id of Object.keys(ix.tree.persons)) {
    const f = face(ix, id);
    const hay = `${allNames(ix, id)} ${norm([f.birth, f.death].map((c) => `${c?.date?.text ?? ''} ${c?.place ?? ''}`).join(' '))}`;
    const parts = hay.split(' ');
    let score = 0;
    for (const w of words) {
      if (parts.some((p) => p.startsWith(w))) score += 0;
      else if (hay.includes(w)) score += 1;
      else if (w.length > 4 && parts.some((p) => Math.abs(p.length - w.length) < 2 && distance(p, w) === 1)) score += 2;
      else { score = -1; break; }
    }
    if (score >= 0) hits.push([score, id]);
  }
  const rank = new Map(hits.map(([s, i]) => [i, s]));
  return byBirth(ix, hits.map((h) => h[1])).sort((a, b) => rank.get(a)! - rank.get(b)!).slice(0, limit);
}

/** Схожі люди перед додаванням (D-5). near — хто вже стоїть на тому самому місці: брати, діти, подружжя. Для них досить імені: прізвище могло змінитися після шлюбу. */
export function similar(ix: Index, n: Name & { maiden?: string }, y?: number, near: Id[] = []): Id[] {
  const g = norm(n.given), own = [norm(n.surname), norm(n.maiden)].filter(Boolean), kin = new Set(near);
  if (!g || (!own.length && !kin.size)) return [];
  return Object.keys(ix.tree.persons).filter((id) => {
    const f = face(ix, id);
    if (norm(f.name.given) !== g) return false;
    const names = [f.name.surname, f.maiden, ...claimsOf(ix, id, 'variant').map((c) => c.name?.surname)].map((x) => norm(x));
    if (!kin.has(id) && !own.some((s) => names.some((x) => x && distance(x, s) <= (s.length > 5 ? 2 : 1)))) return false;
    if (n.patronymic && f.name.patronymic && distance(norm(n.patronymic), norm(f.name.patronymic)) > 2) return false;
    const b = birthYear(ix, id);
    return y === undefined || b === undefined || Math.abs(y - b) <= 3;
  }).sort((a, b) => +kin.has(b) - +kin.has(a));
}

export const pendingItems = (p: Proposal) => p.items.filter((i) => i.state === 'pending').length;

/** Усі файли матеріалу в сховищі: знімок, а для PDF ще й сам документ. */
export const filesIn = (m?: Material): string[] => (m?.file?.kind === 'stored' ? [m.file.key, ...(m.file.doc ? [m.file.doc] : [])] : []);
