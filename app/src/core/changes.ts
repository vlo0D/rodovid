import { understood } from './dates';
import { newId } from './ids';
import { kinship } from './kinship';
import {
  childrenOfUnion, claimsOf, homeUnion, indexTree, mainClaim, mainParents, siblings, unions, wouldLoop, type Index,
} from './tree';
import {
  LIMITS, type Claim, type ClaimKind, type FuzzyDate, type Id, type Material, type Name, type ParentLink, type Person, type ProposalItem, type Status, type TableName, type Tables, type Tree, type Union,
} from './types';

/** AD-3: єдиний спосіб змінити дерево. before/after === undefined означає «запису немає». */
export interface Op { table: TableName; id: Id; before?: Tables[TableName]; after?: Tables[TableName] }
export interface ChangeSet { id: Id; label: string; at: string; ops: Op[] }

export class ConflictError extends Error { constructor(public op: Op) { super('conflict'); this.name = 'ConflictError'; } }
/** Той самий вміст. Порядок полів і порожні (undefined) поля не важать: після читання зі сховища він інший. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => same(x[k], y[k]));
}

/** Застосовує набір цілим або не застосовує зовсім: чужа зміна не затирається (D-7). */
export function applyChangeSet(tree: Tree, cs: ChangeSet): Tree {
  const next = { ...tree } as Tree;
  const copied = new Set<TableName>();
  for (const op of cs.ops) {
    if (!copied.has(op.table)) { (next as Record<string, unknown>)[op.table] = { ...next[op.table] }; copied.add(op.table); }
    const t = next[op.table] as Record<Id, unknown>;
    if (!same(t[op.id], op.before)) throw new ConflictError(op);
    if (op.after === undefined) delete t[op.id]; else t[op.id] = op.after;
  }
  return next;
}
export const invert = (cs: ChangeSet): ChangeSet => ({
  ...cs, id: newId(), ops: [...cs.ops].reverse().map((o) => ({ table: o.table, id: o.id, before: o.after, after: o.before })),
});

/** Збирає зміни над робочою копією й віддає один набір. */
class Draft {
  tree: Tree;
  private first = new Map<string, Op>();
  constructor(base: Tree) { this.tree = { ...base }; for (const t of ['persons', 'unions', 'links', 'claims', 'materials', 'citations', 'proposals'] as TableName[]) (this.tree as Record<string, unknown>)[t] = { ...base[t] }; }
  set<T extends TableName>(table: T, id: Id, after: Tables[T] | undefined) {
    const t = this.tree[table] as Record<Id, Tables[T]>;
    const k = `${table}/${id}`;
    const op = this.first.get(k);
    if (op) op.after = after; else this.first.set(k, { table, id, before: t[id], after });
    if (after === undefined) delete t[id]; else t[id] = after;
  }
  put<T extends TableName>(table: T, row: Tables[T]) { this.set(table, row.id, row); return row; }
  get ix(): Index { return indexTree(this.tree); }
  done(label: string): ChangeSet {
    return { id: newId(), label, at: new Date().toISOString(), ops: [...this.first.values()].filter((o) => !same(o.before, o.after)) };
  }
}

// ---------- люди ----------
export interface PersonInput {
  sex: Person['sex'];
  name: Name;
  maiden?: string;
  birth?: FuzzyDate | null;
  birthPlace?: string;
  death?: FuzzyDate | null;
  deathPlace?: string;
  living?: boolean;
  note?: string;
  origin?: string;
  status: Status;
}
const clean = (s?: string) => s?.trim().replace(/\s+/g, ' ').slice(0, LIMITS.short) || undefined;
const cleanDate = (d?: FuzzyDate | null) => (d ? { ...d, text: d.text.slice(0, LIMITS.short) } : undefined);
const cleanNote = (s?: string) => s?.trim().slice(0, LIMITS.note) || undefined;
const cleanName = (n: Name): Name => {
  const out: Name = {};
  for (const k of ['surname', 'given', 'patronymic'] as const) { const v = clean(n[k]); if (v) out[k] = v; }
  return out;
};

/** Один головний факт цього виду: оновлює, створює або прибирає. was — джерело імені до зміни. */
function setMain(d: Draft, subject: Id, kind: ClaimKind, v: Partial<Claim> | null, status: Status, origin?: string, was?: string) {
  // Відхилене ім'я — теж ім'я цієї людини, другого не заводимо
  const old = mainClaim(d.ix, subject, kind) ?? (kind === 'name' ? claimsOf(d.ix, subject, kind)[0] : undefined);
  if (!v) { if (old) dropClaim(d, old.id); return; }
  // «24.09.1908 за старим календарем»: межі знає запис, а форма — лише слова. Ті самі слова — та сама дата
  if (v.date && old?.date?.text === v.date.text) v = { ...v, date: old.date };
  const strip = (o: object) => Object.fromEntries(Object.entries(o).filter(([, x]) => x !== undefined));
  if (!old) { d.put('claims', strip({ id: newId(), subject, kind, status, origin, preferred: true, ...v }) as Claim); return; }
  // Звіряємо лише те, що є у формі: слова в самому факті вона не показує й стерти не може
  const changed = Object.keys(v).some((k) => !same(v[k as keyof Claim], old[k as keyof Claim]));
  if (!changed) {
    // Змінили лише джерело: воно стосується імені та фактів, записаних разом із ним
    const next = { ...old, status: kind === 'name' ? status : old.status, ...(origin && old.origin === was ? { origin } : {}) };
    if (!same(next, old)) d.put('claims', next);
    return;
  }
  // Факт із документом не переписуємо: нова версія стає поруч (INV-9)
  if (d.ix.citations.get(old.id)?.length) {
    d.put('claims', { ...old, preferred: false });
    d.put('claims', strip({ id: newId(), subject, kind, status, origin, preferred: true, ...v }) as Claim);
  } else {
    d.put('claims', strip({ ...old, ...v, status: kind === 'name' ? status : old.status, origin: origin ?? old.origin }) as Claim);
  }
}
function dropClaim(d: Draft, id: Id) {
  for (const c of d.ix.citations.get(id) ?? []) d.set('citations', c.id, undefined);
  d.set('claims', id, undefined);
}
function writePerson(d: Draft, id: Id, p: PersonInput) {
  const person: Person = { id, sex: p.sex };
  const death = cleanDate(p.death), deathPlace = clean(p.deathPlace), birth = cleanDate(p.birth), birthPlace = clean(p.birthPlace);
  const living = death || deathPlace ? false : p.living;
  if (living !== undefined) person.living = living;
  d.put('persons', person);
  const o = clean(p.origin), was = mainClaim(d.ix, id, 'name')?.origin;
  setMain(d, id, 'name', { name: cleanName(p.name) }, p.status, o, was);
  const maiden = clean(p.maiden);
  setMain(d, id, 'maiden', maiden ? { name: { surname: maiden } } : null, p.status, o, was);
  setMain(d, id, 'birth', birth || birthPlace ? { date: birth, place: birthPlace } : null, p.status, o, was);
  setMain(d, id, 'death', death || deathPlace ? { date: death, place: deathPlace } : null, p.status, o, was);
  const note = cleanNote(p.note);
  setMain(d, id, 'note', note ? { text: note } : null, p.status, o, was);
}

export const editPerson = (tree: Tree, id: Id, p: PersonInput, label: string): ChangeSet => {
  const d = new Draft(tree); writePerson(d, id, p); return d.done(label);
};

// ---------- родичі ----------
export type Add =
  | { kind: 'father' | 'mother' | 'parent'; of: Id }
  /** union: сімейна група, до якої додати; 'father' | 'mother' — спільний лише цей із батьків. */
  | { kind: 'sibling'; of: Id; shared?: Id }
  | { kind: 'spouse'; of: Id; adopt?: Id }
  | { kind: 'child'; of: Id; union?: Id };

export class LoopError extends Error { constructor() { super('loop'); this.name = 'LoopError'; } }
/** У людини вже є інші відомі батьки, третього рідного бути не може. Для форми це така сама відмова, як коло. */
export class ParentsError extends LoopError { constructor() { super(); this.message = 'parents'; this.name = 'ParentsError'; } }

/** who — нова людина або та, яка вже є в дереві («Це вона»). */
export function addRelative(tree: Tree, add: Add, who: PersonInput | Id, label: string): { change: ChangeSet; id: Id } {
  const d = new Draft(tree);
  const id = typeof who === 'string' ? who : newId();
  if (id === add.of) throw new LoopError();
  const status: Status = typeof who === 'string' ? 'family' : who.status;
  if (typeof who !== 'string') writePerson(d, id, who);

  const newUnion = (partners: Id[]) => d.put('unions', { id: newId(), partners, status });
  /** Дитина в сім'ї: зв'язок з кожним із батьків, а поки їх не знаємо — лише із сім'єю. */
  const place = (child: Id, u: Union) => {
    const links = Object.values(d.tree.links).filter((l) => l.child === child && l.union === u.id);
    if (u.partners.length) for (const l of links) if (l.parent === null) d.set('links', l.id, undefined);
    for (const parent of u.partners.length ? u.partners : [null]) {
      if (parent && wouldLoop(d.ix, child, parent)) throw new LoopError();
      if (!links.some((l) => l.parent === parent)) d.put('links', { id: newId(), child, parent, union: u.id, type: links[0]?.type ?? 'birth', status });
    }
  };
  /** Дві сім'ї виявилися однією: діти, шлюб і зв'язки переходять до другої. */
  const merge = (from: Union, to: Union) => {
    const kids = childrenOfUnion(d.ix, from.id);
    for (const l of Object.values(d.tree.links)) if (l.union === from.id) d.put('links', { ...l, union: to.id });
    for (const c of d.ix.claims.get(from.id) ?? []) d.put('claims', { ...c, subject: to.id, preferred: c.preferred && !mainClaim(d.ix, to.id, c.kind) });
    d.set('unions', from.id, undefined);
    for (const c of kids) place(c, to);
  };
  const inside = (a: Union, b: Union) => a.partners.every((p) => b.partners.includes(p));
  /** Новий партнер у групі стає батьком чи матір'ю її дітей. */
  const join = (u: Union, p: Id) => {
    const un = d.put('unions', { ...u, partners: [...u.partners, p] });
    for (const c of childrenOfUnion(d.ix, u.id)) place(c, un);
    const twin = un.partners.length === 2 && Object.values(d.tree.unions).find((x) => x.id !== un.id && x.partners.length === 2 && inside(x, un));
    if (twin) merge(twin, un);
  };
  /** Рідна сім'я дитини. Прийомна не рахується: рідні батьки їй не подружжя. */
  const homeOf = (child: Id) => {
    const u = homeUnion(d.ix, child);
    return u && Object.values(d.tree.links).some((l) => l.child === child && l.union === u.id && l.type === 'birth') ? u : undefined;
  };
  const addParent = (child: Id, p: Id) => {
    const u = homeOf(child);
    if (!u) place(child, newUnion([p]));
    else if (u.partners.includes(p)) return;
    else if (u.partners.length < 2) join(u, p);
    else throw new ParentsError();
  };
  /** Людина з дерева стає дитиною цієї сім'ї разом зі своїми братами й сестрами. */
  const bring = (child: Id, u: Union) => {
    const home = homeOf(child);
    if (!home) place(child, u);
    else if (home.id === u.id) return;
    else if (inside(home, u)) merge(home, u);
    else if (inside(u, home)) merge(u, home);
    else throw new ParentsError();
  };

  if (add.kind === 'spouse') {
    const lone = add.adopt ? d.tree.unions[add.adopt] : undefined;
    if (lone && lone.partners.length === 1 && lone.partners[0] === add.of) join(lone, id);
    else if (!unions(d.ix, add.of).some((u) => u.partners.includes(id))) newUnion([add.of, id]);
  } else if (add.kind === 'child') {
    const home = homeOf(id);
    // Діти без другого з батьків — одна сім'я, доки не сказано іншого
    const lone = home?.partners.length ? undefined : unions(d.ix, add.of).find((u) => u.partners.length === 1 && childrenOfUnion(d.ix, u.id).length);
    const u = add.union ? d.tree.unions[add.union]! : lone;
    if (home?.partners.includes(add.of)) { /* вже дитина цієї людини */ }
    else if (u) bring(id, u);
    else addParent(id, add.of);
  } else if (add.kind === 'sibling') {
    const mine = homeUnion(d.ix, add.of), other = homeOf(id);
    if (add.shared) addParent(id, add.shared);
    else if (mine) bring(id, mine);
    else if (other) place(add.of, other);
    else { const u = newUnion([]); place(add.of, u); place(id, u); }
  } else addParent(add.of, id);
  return { change: d.done(label), id };
}

/** Людина між поколіннями: без неї рід над нею відпав би від решти, тож на її місці лишається «Ім'я невідоме». */
const between = (ix: Index, id: Id) => ix.childLinks.has(id) && (ix.parents.has(id) || siblings(ix, id).length > 0);

/** Що зникне разом із людиною (показуємо до видалення, D-6). */
export function removalImpact(tree: Tree, id: Id) {
  const ix = indexTree(tree);
  const cl = ix.claims.get(id) ?? [], keeps = between(ix, id);
  /** Хто мені рідня, хоч би й через шлюб. */
  const kin = (x: Index) => [...kinship(x).place].filter(([, p]) => p.kin.type !== 'none').map(([k]) => k);
  const left = keeps || id === tree.me ? null : new Set(kin(indexTree(applyChangeSet(tree, removePerson(tree, id, '')))));
  return {
    /** true — зникнуть лише відомості, а місце в дереві та всі зв'язки лишаться. */
    keeps,
    /** Хто більше не матиме зв'язку зі мною. */
    lost: left ? kin(ix).filter((x) => x !== id && !left.has(x)).sort() : [],
    facts: cl.filter((c) => c.kind !== 'name').length,
    materials: (ix.materialsOf.get(id) ?? []).length,
    /** Діти, які лишаться без жодного відомого з батьків. */
    orphans: keeps ? [] : [...new Set((ix.childLinks.get(id) ?? []).map((l) => l.child))].filter((c) => (ix.parents.get(c) ?? []).every((l) => l.parent === id)).sort(),
  };
}
export function removePerson(tree: Tree, id: Id, label: string): ChangeSet {
  if (id === tree.me) throw new Error('me');
  const d = new Draft(tree);
  const ix = d.ix;
  for (const c of ix.claims.get(id) ?? []) dropClaim(d, c.id);
  for (const m of Object.values(tree.materials)) if (m.people.includes(id)) d.put('materials', { ...m, people: m.people.filter((p) => p !== id) });
  for (const p of Object.values(tree.proposals)) if (p.items.some((i) => i.person === id)) {
    const items = p.items.filter((i) => i.person !== id);
    d.set('proposals', p.id, items.length ? { ...p, items } : undefined);
  }
  if (between(ix, id)) { d.put('persons', { id, sex: tree.persons[id]!.sex }); return d.done(label); }
  const near = new Set(Object.values(tree.unions).filter((u) => u.partners.includes(id)).map((u) => u.id));
  for (const l of Object.values(tree.links)) if (l.child === id) near.add(l.union);
  for (const l of Object.values(tree.links)) if (l.child === id) d.set('links', l.id, undefined);
  for (const u of Object.values(tree.unions)) {
    if (!u.partners.includes(id)) continue;
    const partners = u.partners.filter((p) => p !== id);
    const kids = childrenOfUnion(d.ix, u.id), type = new Map<Id, ParentLink['type']>();
    for (const l of Object.values(d.tree.links)) if (l.union === u.id && l.parent === id) { type.set(l.child, l.type); d.set('links', l.id, undefined); }
    // Брати й сестри лишаються разом, навіть коли батьків уже не знаємо
    if (!partners.length && kids.length > 1) for (const c of kids) d.put('links', { id: newId(), child: c, parent: null, union: u.id, type: type.get(c) ?? 'birth', status: u.status });
    d.put('unions', { ...u, partners });
  }
  tidy(d, near);
  d.set('persons', id, undefined);
  return d.done(label);
}
/** Порожні сімейні групи серед названих: нікого, або одна людина без дітей. */
function tidy(d: Draft, near: Set<Id>) {
  const ix = d.ix;
  for (const u of Object.values(d.tree.unions)) {
    if (!near.has(u.id)) continue;
    const kids = childrenOfUnion(ix, u.id).length;
    if ((u.partners.length === 0 && kids < 2) || (u.partners.length === 1 && kids === 0)) {
      for (const l of ix.unionLinks.get(u.id) ?? []) d.set('links', l.id, undefined);
      for (const c of ix.claims.get(u.id) ?? []) dropClaim(d, c.id);
      d.set('unions', u.id, undefined);
    }
  }
}

export function setMarriage(tree: Tree, union: Id, date: FuzzyDate | null, place: string, label: string): ChangeSet {
  const d = new Draft(tree);
  setMain(d, union, 'marriage', date || clean(place) ? { date: cleanDate(date), place: clean(place) } : null, 'family');
  return d.done(label);
}
export function setStatus(tree: Tree, person: Id, status: Status, label: string): ChangeSet {
  const d = new Draft(tree);
  const c = claimsOf(d.ix, person, 'name')[0];
  if (c) d.put('claims', { ...c, status });
  return d.done(label);
}
export function preferClaim(tree: Tree, claim: Id, label: string): ChangeSet {
  const d = new Draft(tree);
  const c = tree.claims[claim]!;
  for (const x of claimsOf(d.ix, c.subject, c.kind)) if (x.preferred !== (x.id === claim)) d.put('claims', { ...x, preferred: x.id === claim });
  return d.done(label);
}
export const addMaterial = (tree: Tree, m: Omit<Material, 'id'>, label: string): ChangeSet => {
  const d = new Draft(tree), text = cleanNote(m.text), { text: _, ...rest } = m;
  d.put('materials', { id: newId(), ...rest, title: clean(m.title) ?? '', ...(text ? { text } : {}) });
  return d.done(label);
};
export function removeMaterial(tree: Tree, id: Id, label: string): ChangeSet {
  const d = new Draft(tree);
  for (const c of Object.values(tree.citations)) if (c.material === id) d.set('citations', c.id, undefined);
  for (const p of Object.values(tree.proposals)) if (p.material === id) d.set('proposals', p.id, undefined);
  d.set('materials', id, undefined);
  return d.done(label);
}

// ---------- знахідки ----------
export const currentText = (ix: Index, i: Pick<ProposalItem, 'person' | 'kind'>): string => {
  const c = i.kind === 'variant' || i.kind === 'service' ? undefined : mainClaim(ix, i.person, i.kind);
  return [c?.date?.text, c?.place].filter(Boolean).join(', ');
};
/** Дерево змінилося після того, як знахідку підготували (A-8). */
export const isStale = (ix: Index, i: ProposalItem) =>
  i.state === 'pending' && (!ix.tree.persons[i.person] || (i.seen !== undefined && i.seen !== currentText(ix, i)));

/** «03.1960» і «березень 1960» — та сама дата. */
const sameDate = (a: FuzzyDate, b: FuzzyDate) => (understood(a) && understood(b) ? a.from === b.from && a.to === b.to : a.text === b.text);

/** Інша версія того самого факту, про яку треба спитати, котра головна. */
export function rival(ix: Index, i: ProposalItem): Claim | undefined {
  if (i.kind !== 'birth' && i.kind !== 'death') return undefined;
  const c = mainClaim(ix, i.person, i.kind);
  if (!c) return undefined;
  const differs = (c.date && i.date && !sameDate(c.date, i.date)) || (c.place && i.place && c.place !== i.place);
  return differs ? c : undefined;
}

export function decide(tree: Tree, proposal: Id, item: Id, state: ProposalItem['state'], label: string, main = true): ChangeSet {
  const d = new Draft(tree);
  const p = tree.proposals[proposal]!;
  const i = p.items.find((x) => x.id === item)!;
  if (i.state === state) return d.done(label); // подвійне натискання
  d.put('proposals', { ...p, items: p.items.map((x) => (x.id === item ? { ...x, state } : x)) });
  if (state !== 'accepted') return d.done(label);
  const ix = d.ix;
  const kind: ClaimKind = i.kind;
  const old = mainClaim(ix, i.person, kind);
  const single = kind === 'birth' || kind === 'death';
  const agrees = single && old && !rival(ix, i);
  const c: Claim = { id: newId(), subject: i.person, kind, status: 'confirmed', preferred: single ? main : true };
  const date = i.date ?? (agrees ? old?.date : undefined), place = i.place ?? (agrees ? old?.place : undefined);
  if (date) c.date = date;
  if (place) c.place = place;
  if (i.name) c.name = i.name;
  const text = i.text ?? (agrees ? old?.text : undefined);
  if (text) c.text = text;
  // Той самий факт, тепер із доказом: стара усна версія не потрібна двічі
  const cited = !!old && !!ix.citations.get(old.id)?.length;
  // Другий документ про вже доведене: лише ще один доказ, а не ще одна версія
  const again = !!agrees && cited && same([c.date?.from, c.date?.to, c.place, c.text], [old.date?.from, old.date?.to, old.place, old.text]);
  if (agrees && old && !cited) dropClaim(d, old.id);
  else if (single && old && !again) d.put('claims', { ...old, preferred: !main });
  if (!again) d.put('claims', c);
  d.put('citations', { id: newId(), claim: again ? old.id : c.id, material: p.material, quote: i.quote });
  const m = d.tree.materials[p.material];
  if (m && !m.people.includes(i.person)) d.put('materials', { ...m, people: [...m.people, i.person] });
  const name = mainClaim(d.ix, i.person, 'name');
  if (name && name.status !== 'confirmed') d.put('claims', { ...name, status: 'confirmed' });
  return d.done(label);
}

/** Порожнє дерево з однією людиною. */
export function startTree(me: PersonInput, title: string): Tree {
  const id = newId();
  const empty: Tree = { schemaVersion: 1, id: newId(), title, me: id, persons: {}, unions: {}, links: {}, claims: {}, materials: {}, citations: {}, proposals: {} };
  const d = new Draft(empty);
  writePerson(d, id, me);
  return d.tree;
}
export { mainParents, unions };
