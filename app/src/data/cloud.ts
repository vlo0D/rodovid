import type { SupabaseClient } from '@supabase/supabase-js';
import type { ChangeSet } from '../core/changes';
import { filesIn } from '../core/tree';
import type { Id, Tree } from '../core/types';
import { came, leave } from './google';
import { StaleError, type Head, type Saved, type Slot, type TreeRepository } from './repository';

/** Адреса сервера й відкритий ключ. Без них сайт працює лише в браузері, як і раніше. */
const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined, KEY = import.meta.env.VITE_SUPABASE_KEY as string | undefined;
export const hasCloud = !!URL_ && !!KEY && typeof window !== 'undefined';

export interface User { id: string; name: string; email: string }
export interface Shelf { id: string; title: string; people: number; role: 'owner' | 'editor'; members: number }
export interface Kin { members: { id: string; name: string; role: 'owner' | 'editor'; person: Id | null; me: boolean }[]; invites: { id: string; label: string; person: Id | null }[] }
/** Чому не вийшло. Текст для людини дає словник. */
export class CloudError extends Error { constructor(public code: 'taken' | 'wrong' | 'weak' | 'email' | 'closed' | 'net') { super(code); this.name = 'CloudError'; } }

let client: Promise<SupabaseClient> | undefined;
/** Бібліотеку вантажимо окремо: без входу вона не потрібна. */
const supa = () => (client ??= import('@supabase/supabase-js').then((m) => m.createClient(URL_!, KEY!, { auth: { storageKey: 'rodovid.auth', detectSessionInUrl: false, flowType: 'pkce' } })));

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error, status } = await (await supa()).rpc(fn, args);
  if (error) throw new CloudError(error.code === '42501' || status === 401 || status === 403 ? 'closed' : 'net');
  return data as T;
}

// ---------- вхід ----------
const asUser = (u?: { id: string; email?: string; user_metadata?: { name?: string } } | null): User | null => (u ? { id: u.id, email: u.email ?? '', name: u.user_metadata?.name || (u.email ?? '').split('@')[0]! } : null);
function why(e: { code?: string; status?: number }): CloudError {
  if (e.code === 'user_already_exists' || e.code === 'email_exists') return new CloudError('taken');
  if (e.code === 'invalid_credentials') return new CloudError('wrong');
  if (e.code === 'weak_password') return new CloudError('weak');
  if (e.code === 'email_address_invalid' || e.code === 'validation_failed') return new CloudError('email');
  return new CloudError('net');
}
export async function onUser(f: (u: User | null) => void): Promise<() => void> {
  if (came?.code) came.failed = !!(await (await supa()).auth.exchangeCodeForSession(came.code, { flowId: came.flow })).error;
  const { data } = (await supa()).auth.onAuthStateChange((_, s) => f(asUser(s?.user)));
  return () => data.subscription.unsubscribe();
}
export async function signUp(name: string, email: string, password: string) {
  const { data, error } = await (await supa()).auth.signUp({ email, password, options: { data: { name } } });
  if (error) throw why(error);
  if (!data.session) throw new CloudError('taken');
}
export async function signIn(email: string, password: string) {
  const { error } = await (await supa()).auth.signInWithPassword({ email, password });
  if (error) throw why(error);
}
let google: Promise<boolean> | undefined;
/** Чи ввімкнено Google на сервері. Кнопку показуємо одразу й ховаємо, лише коли сервер каже «ні»: так екран не стрибає. */
export const hasGoogle = () => (google ??= fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY! } }).then((r) => r.json()).then((s) => s.external?.google !== false).catch(() => { google = undefined; return true; }));
/** Веде на сторінку Google; назад — на те саме місце, зокрема на запрошення. */
export async function viaGoogle() {
  leave();
  const { error } = await (await supa()).auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } });
  if (error) throw why(error);
}
export const signOut = async () => { await (await supa()).auth.signOut({ scope: 'local' }); };

// ---------- дерева й рідні ----------
export const myTrees = () => rpc<Shelf[]>('my_trees');
export interface Added { name: string; me: boolean; at: string }
/** Хто додав кожну людину, якої не було в завантаженому дереві. */
export const authorsOf = (tree: string) => rpc<Record<Id, Added>>('authors_of', { tree });
export const kinOf = (tree: string) => rpc<Kin>('kin_of', { tree });
export const removeMember = (tree: string, member: string) => rpc<null>('remove_member', { tree, member });
export const revokeInvite = (tree: string, invite: string) => rpc<null>('revoke_invite', { tree, invite });
export const inviteInfo = (token: string) => rpc<{ title: string } | null>('invite_info', { token });
export const joinTree = (token: string) => rpc<string | null>('join_tree', { token });
export const invite = async (tree: string, person: Id | null, label: string) => `${location.origin}${location.pathname}#/join/${await rpc<string>('invite', { tree, person, label })}`;

const LANES = 6;
/** По кілька знімків одразу: сто сканів по черзі йшли б пів хвилини. */
async function lanes<T>(all: T[], f: (x: T) => Promise<unknown>) {
  const rest = [...all];
  await Promise.all(Array.from({ length: LANES }, async () => { for (let x; (x = rest.shift()) !== undefined;) await f(x); }));
}
const stored = (t: Tree) => Object.values(t.materials).flatMap(filesIn);

/** Кладе дерево на сервер разом зі знімками. Не дійшло хоч щось — не лишаємо половини. */
export async function createTree(tree: Tree, fileOf: (key: string) => Promise<Blob | undefined>, person: Id | null = tree.me): Promise<string> {
  const id = await rpc<string>('create_tree', { doc: tree, person });
  try { await lanes(stored(tree), async (k) => { const b = await fileOf(k); if (b) await cloud.putFile(k, b, id); }); } catch (e) { await deleteTree(id, tree).catch(() => {}); throw e; }
  return id;
}
export async function deleteTree(id: string, tree: Tree) {
  await cloud.dropFiles(stored(tree), id);
  await rpc('delete_tree', { tree: id });
}

interface Row { doc: Tree; seq: number; person: Id | null; role?: Shelf['role'] }
/** AD-7: те саме сховище, але дерево лежить на сервері й спільне. «Ви» в кожного свої, історія повернень теж. */
class CloudRepository implements TreeRepository {
  readonly durable = true;
  private mine = new Map<Slot, { title: string; role: Shelf['role']; base: Id; me: Id; undo: ChangeSet[]; redo: ChangeSet[] }>();

  private saved(slot: Slot, r: Row): Saved {
    const has = (x?: Id | null): x is Id => !!x && !!r.doc.persons?.[x];
    // Людину, від імені якої дивимося, міг видалити хтось інший
    const me = [r.person, r.doc.me, Object.keys(r.doc.persons ?? {})[0]].find(has) ?? r.doc.me, was = this.mine.get(slot);
    const m = { title: r.doc.title, role: r.role ?? was?.role ?? 'editor', base: r.doc.me, me, undo: was?.undo ?? [], redo: was?.redo ?? [] };
    this.mine.set(slot, m);
    return { tree: { ...r.doc, me }, undo: m.undo, redo: m.redo, seq: r.seq };
  }
  owns(slot: Slot) { return this.mine.get(slot)?.role === 'owner'; }
  async load(slot: Slot) { const r = await rpc<Row | null>('load_tree', { tree: slot }); return r ? this.saved(slot, r) : undefined; }
  async save(slot: Slot, s: Saved, changes: ChangeSet[] = []) {
    const m = this.mine.get(slot)!, { me } = s.tree;
    if (me !== m.me) { await rpc('sit_as', { tree: slot, person: me }); m.me = me; }
    if (!changes.length && s.tree.title === m.title) return s.seq;
    const base = s.tree.persons[m.base] ? m.base : me;
    const r = await rpc<Row & { stale?: boolean }>('save_tree', { tree: slot, base: s.seq, doc: { ...s.tree, me: base }, body: changes });
    if (r.stale) throw new StaleError(this.saved(slot, r));
    Object.assign(m, { title: s.tree.title, base, undo: s.undo, redo: s.redo });
    return r.seq;
  }
  head(slot: Slot) { return rpc<Head | null>('tree_head', { tree: slot }); }
  async remove(slot: Slot) { const s = await this.load(slot); if (s) await deleteTree(slot, s.tree); }
  async putFile(key: string, b: Blob, slot: Slot = '') {
    const { error } = await (await supa()).storage.from('scans').upload(`${slot}/${key}`, b, { contentType: b.type, upsert: true });
    if (error) throw new CloudError('net');
  }
  async getFile(key: string, slot: Slot = '') {
    const { data, error } = await (await supa()).storage.from('scans').download(`${slot}/${key}`);
    if (!error) return data;
    if ((error as { status?: number }).status === 404 || (error as { status?: number }).status === 400) return undefined;
    throw new CloudError('net');
  }
  async dropFiles(keys: string[], slot: Slot = '') {
    if (!keys.length) return;
    const { error } = await (await supa()).storage.from('scans').remove(keys.map((k) => `${slot}/${k}`));
    if (error) throw new CloudError('net');
  }
}
export const cloud = new CloudRepository();
