-- Спільні дерева. Таблиці закриті: сайт працює лише через функції нижче, а вони перевіряють участь (AD-8).
create schema if not exists app;

create table public.trees (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  people int not null,
  seq int not null default 1,
  doc jsonb not null check (pg_column_size(doc) < 8000000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users on delete set null
);
create table public.members (
  tree_id uuid not null references public.trees on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('owner', 'editor')),
  person text check (char_length(person) <= 80), -- ким є учасник у цьому дереві
  joined_at timestamptz not null default now(),
  primary key (tree_id, user_id)
);
create index on public.members (user_id);
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  tree_id uuid not null references public.trees on delete cascade,
  token_hash bytea not null unique, -- саме посилання в базі не лежить
  person text check (char_length(person) <= 80),
  label text not null default '',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_by uuid references auth.users on delete set null,
  used_at timestamptz
);
create index on public.invites (tree_id);
-- Хто, коли й що змінив: з цього можна повернути будь-яку правку
create table public.changes (
  tree_id uuid not null references public.trees on delete cascade,
  seq int not null,
  by uuid references auth.users on delete set null,
  at timestamptz not null default now(),
  body jsonb not null check (pg_column_size(body) < 8000000),
  primary key (tree_id, seq)
);

alter table public.trees enable row level security;
alter table public.members enable row level security;
alter table public.invites enable row level security;
alter table public.changes enable row level security;
revoke all on public.trees, public.members, public.invites, public.changes from anon, authenticated;

create function app.role_of(tree uuid) returns text language sql stable security definer set search_path = '' as
$$ select role from public.members where tree_id = tree and user_id = auth.uid() $$;
create function app.must(tree uuid, owner boolean default false) returns void language plpgsql stable security definer set search_path = '' as $$
declare r text := app.role_of(tree);
begin
  if r is null or (owner and r <> 'owner') then raise exception 'closed' using errcode = '42501'; end if;
end $$;
create function app.name_of(who uuid) returns text language sql stable security definer set search_path = '' as
$$ select left(coalesce(nullif(raw_user_meta_data ->> 'name', ''), split_part(email, '@', 1)), 80) from auth.users where id = who $$;
create function app.hash(token text) returns bytea language sql immutable set search_path = '' as $$ select sha256(convert_to(token, 'UTF8')) $$;
create function app.check_doc(doc jsonb) returns void language plpgsql immutable set search_path = '' as $$
begin
  if doc ->> 'schemaVersion' is distinct from '1' or jsonb_typeof(doc -> 'persons') is distinct from 'object' or jsonb_typeof(doc -> 'title') is distinct from 'string'
  then raise exception 'bad tree' using errcode = '22023'; end if;
end $$;
create function app.people(doc jsonb) returns int language sql immutable set search_path = '' as $$ select count(*)::int from jsonb_object_keys(doc -> 'persons') $$;

-- ---------- дерева ----------
create function public.my_trees() returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', t.id, 'title', t.title, 'people', t.people, 'role', m.role,
    'members', (select count(*) from public.members x where x.tree_id = t.id)) order by m.joined_at), '[]'::json)
  from public.members m join public.trees t on t.id = m.tree_id where m.user_id = auth.uid()
$$;
create function public.create_tree(doc jsonb, person text) returns uuid language plpgsql security definer set search_path = '' as $$
declare made uuid;
begin
  if auth.uid() is null then raise exception 'closed' using errcode = '42501'; end if;
  if (select count(*) from public.members m where m.user_id = auth.uid() and m.role = 'owner') >= 10 then raise exception 'too many trees' using errcode = '54000'; end if;
  perform app.check_doc(doc);
  insert into public.trees (title, people, doc, updated_by) values (doc ->> 'title', app.people(doc), doc, auth.uid()) returning id into made;
  insert into public.members (tree_id, user_id, role, person) values (made, auth.uid(), 'owner', create_tree.person);
  return made;
end $$;
create function public.load_tree(tree uuid) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('doc', t.doc, 'seq', t.seq, 'role', m.role, 'person', m.person)
  from public.trees t join public.members m on m.tree_id = t.id and m.user_id = auth.uid() where t.id = tree
$$;
create function public.tree_head(tree uuid) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('seq', t.seq, 'by', case when t.updated_by is distinct from auth.uid() then app.name_of(t.updated_by) end)
  from public.trees t join public.members m on m.tree_id = t.id and m.user_id = auth.uid() where t.id = tree
$$;
-- Записує, лише якщо ніхто не встиг раніше; інакше віддає нинішнє дерево, і сайт накладає зміну поверх нього (AD-9)
create function public.save_tree(tree uuid, base int, doc jsonb, body jsonb) returns json language plpgsql security definer set search_path = '' as $$
declare cur public.trees;
begin
  perform app.must(tree);
  perform app.check_doc(doc);
  select * into cur from public.trees t where t.id = tree for update;
  if cur.seq <> base then return json_build_object('stale', true, 'doc', cur.doc, 'seq', cur.seq, 'person', (select m.person from public.members m where m.tree_id = tree and m.user_id = auth.uid())); end if;
  update public.trees t set doc = save_tree.doc, title = save_tree.doc ->> 'title', people = app.people(save_tree.doc), seq = base + 1, updated_at = now(), updated_by = auth.uid() where t.id = tree;
  insert into public.changes (tree_id, seq, by, body) values (tree, base + 1, auth.uid(), save_tree.body);
  return json_build_object('seq', base + 1);
end $$;
create function public.delete_tree(tree uuid) returns void language plpgsql security definer set search_path = '' as $$
begin perform app.must(tree, true); delete from public.trees t where t.id = tree; end $$;

-- ---------- учасники ----------
create function public.sit_as(tree uuid, person text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.must(tree);
  update public.members m set person = sit_as.person where m.tree_id = tree and m.user_id = auth.uid();
end $$;
create function public.kin_of(tree uuid) returns json language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.must(tree);
  return json_build_object(
    'members', (select json_agg(json_build_object('id', m.user_id, 'name', app.name_of(m.user_id), 'role', m.role, 'person', m.person, 'me', m.user_id = auth.uid()) order by m.joined_at) from public.members m where m.tree_id = tree),
    'invites', (select coalesce(json_agg(json_build_object('id', i.id, 'label', i.label, 'person', i.person) order by i.created_at), '[]'::json) from public.invites i
      where i.tree_id = tree and i.used_at is null and i.expires_at > now() and app.role_of(tree) = 'owner'));
end $$;
create function public.remove_member(tree uuid, member uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.must(tree, member <> auth.uid());
  -- Дерево не лишається без власника
  if (select role from public.members m where m.tree_id = tree and m.user_id = member) = 'owner' then raise exception 'owner' using errcode = '42501'; end if;
  delete from public.members m where m.tree_id = tree and m.user_id = member;
end $$;
create function public.invite(tree uuid, person text, label text) returns text language plpgsql security definer set search_path = '' as $$
declare token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform app.must(tree, true);
  if (select count(*) from public.invites i where i.tree_id = tree and i.used_at is null and i.expires_at > now()) >= 50 then raise exception 'too many invites' using errcode = '54000'; end if;
  insert into public.invites (tree_id, token_hash, person, label) values (tree, app.hash(token), invite.person, left(coalesce(invite.label, ''), 120));
  return token;
end $$;
create function public.revoke_invite(tree uuid, invite uuid) returns void language plpgsql security definer set search_path = '' as $$
begin perform app.must(tree, true); delete from public.invites i where i.id = revoke_invite.invite and i.tree_id = tree; end $$;
-- Єдине, що видно без входу: назва дерева тому, хто має чинне посилання
create function public.invite_info(token text) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('title', t.title) from public.invites i join public.trees t on t.id = i.tree_id
  where i.token_hash = app.hash(token) and i.expires_at > now() and (i.used_at is null or i.used_by = auth.uid())
$$;
create function public.join_tree(token text) returns uuid language plpgsql security definer set search_path = '' as $$
declare i public.invites;
begin
  if auth.uid() is null then raise exception 'closed' using errcode = '42501'; end if;
  select * into i from public.invites x where x.token_hash = app.hash(token) for update;
  if i.id is null then return null; end if;
  if app.role_of(i.tree_id) is not null then return i.tree_id; end if; -- вже в дереві: посилання не витрачаємо
  if i.used_at is not null or i.expires_at <= now() then return null; end if;
  insert into public.members (tree_id, user_id, role, person) values (i.tree_id, auth.uid(), 'editor', i.person);
  update public.invites x set used_by = auth.uid(), used_at = now() where x.id = i.id;
  return i.tree_id;
end $$;

-- Кожна функція в Postgres спершу доступна всім: закриваємо й відкриваємо лише потрібне
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema app from public, anon, authenticated;
grant execute on function public.my_trees(), public.create_tree(jsonb, text), public.load_tree(uuid), public.tree_head(uuid), public.save_tree(uuid, int, jsonb, jsonb), public.delete_tree(uuid),
  public.sit_as(uuid, text), public.kin_of(uuid), public.remove_member(uuid, uuid), public.invite(uuid, text, text), public.revoke_invite(uuid, uuid), public.join_tree(text) to authenticated;
grant execute on function public.invite_info(text) to anon, authenticated;

-- ---------- скани ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('scans', 'scans', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']);
grant usage on schema app to authenticated;
grant execute on function app.role_of(uuid) to authenticated;
-- Знімок лежить у теці свого дерева: <дерево>/<ключ>
create policy "scans: учасники читають" on storage.objects for select to authenticated using (bucket_id = 'scans' and app.role_of(((storage.foldername(name))[1])::uuid) is not null);
create policy "scans: учасники додають" on storage.objects for insert to authenticated with check (bucket_id = 'scans' and app.role_of(((storage.foldername(name))[1])::uuid) is not null);
create policy "scans: учасники замінюють" on storage.objects for update to authenticated using (bucket_id = 'scans' and app.role_of(((storage.foldername(name))[1])::uuid) is not null);
create policy "scans: учасники прибирають" on storage.objects for delete to authenticated using (bucket_id = 'scans' and app.role_of(((storage.foldername(name))[1])::uuid) is not null);
