// Та сама база, що й на сервері: справжній Postgres (PGlite) зі справжніми міграціями. Нею ходять і двійник Supabase, і перевірка прав.
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../../../server/supabase/migrations/', import.meta.url);
/** Міграції за порядком: from включно, to — ні. */
export async function migrate(db, from = '', to = '~') { for (const f of readdirSync(dir).sort()) if (f >= from && f < to) await db.exec(readFileSync(new URL(f, dir), 'utf8')); }
export async function openBase(to) {
  const db = new PGlite();
  // Те, що в Supabase вже є до нашої міграції
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create schema storage;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, encrypted_password text, raw_user_meta_data jsonb);
    create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete cascade, provider text, identity_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text references storage.buckets, name text, primary key (bucket_id, name));
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    grant usage on schema public, auth, storage to anon, authenticated;
    grant execute on function auth.uid(), storage.foldername(text) to anon, authenticated;
    grant all on storage.objects to authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
  `);
  await migrate(db, '', to);
  return db;
}
/** Обліковий запис із паролем: пошти ніхто не перевіряв. */
export async function byPassword(db, name, email, password) {
  const u = (await db.query('insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1, $2, $3) returning *', [email, password, JSON.stringify(name ? { name } : {})])).rows[0];
  await db.query(`insert into auth.identities (user_id, provider, identity_data) values ($1, 'email', $2)`, [u.id, JSON.stringify({ email, email_verified: false })]);
  return u;
}
/** Вхід через Google. Та сама пошта веде в той самий запис, як у Supabase, навіть якщо його створили паролем. */
export async function byGoogle(db, name, email = `google-${randomUUID()}@example.test`) {
  const had = (await db.query('select * from auth.users where email = $1', [email])).rows[0];
  const u = had ?? (await db.query('insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning *', [email, JSON.stringify({ name })])).rows[0];
  if (!(await db.query(`select 1 from auth.identities where user_id = $1 and provider = 'google'`, [u.id])).rows.length) await db.query(`insert into auth.identities (user_id, provider, identity_data) values ($1, 'google', $2)`, [u.id, JSON.stringify({ email, email_verified: true })]);
  return u;
}
/** Запит від імені людини: та сама роль і ті самі права, що в Supabase. */
export const as = (db, uid, f) => db.transaction(async (tx) => {
  await tx.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid }) : '']);
  await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
  return f(tx);
});
/** Виклик функції бази так, як це робить сайт. */
export const call = (db, uid, fn, args = {}) => as(db, uid, async (tx) => (await tx.query(`select to_jsonb(public.${fn}(${Object.keys(args).map((k, i) => `"${k.replace(/\W/g, '')}" => $${i + 1}`).join(', ')})) as v`,
  Object.values(args).map((v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : v)))).rows[0].v);
