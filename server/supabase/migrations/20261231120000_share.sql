-- Спільний доступ (AD-19): одне посилання на дерево, список пошт, запити й права кожного.
-- Посилання саме нічого не відкриває: воно лише дає змогу попросити доступ.
create function app.fresh_token() returns text language sql volatile set search_path = '' as $$ select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') $$;

alter table public.trees
  add door text not null default 'owner' check (door in ('owner', 'editor')), -- хто впускає людей
  add fresh text not null default 'viewer' check (fresh in ('viewer', 'editor')); -- права нових
alter table public.members drop constraint members_role_check;
alter table public.members add constraint members_role_check check (role in ('owner', 'editor', 'viewer'));
alter table public.members add let_by uuid references auth.users on delete set null; -- хто впустив

-- Вимкнені посилання лишаємо: за ними учасник і далі потрапляє у своє дерево
create table public.links (
  token text primary key,
  tree_id uuid not null references public.trees on delete cascade,
  live boolean not null default true
);
create unique index on public.links (tree_id) where live;
create index on public.links (tree_id);
insert into public.links (token, tree_id) select app.fresh_token(), id from public.trees;
-- Чию пошту додали наперед: key — адреса, як її розуміє Google, email — як її написали
create table public.guests (
  tree_id uuid not null references public.trees on delete cascade,
  key text not null,
  email text not null check (char_length(email) <= 254),
  role text not null check (role in ('viewer', 'editor')),
  let_by uuid references auth.users on delete set null,
  at timestamptz not null default now(),
  primary key (tree_id, key)
);
create table public.asks (
  tree_id uuid not null references public.trees on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  refused boolean not null default false,
  primary key (tree_id, user_id)
);
create index on public.asks (user_id);
alter table public.links enable row level security;
alter table public.guests enable row level security;
alter table public.asks enable row level security;
revoke all on public.links, public.guests, public.asks from anon, authenticated;

-- ---------- хто що може ----------
create function app.edits(tree uuid) returns boolean language sql stable security definer set search_path = '' as $$ select coalesce(app.role_of(tree) in ('owner', 'editor'), false) $$;
create function app.must_edit(tree uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin if not app.edits(tree) then raise exception 'closed' using errcode = '42501'; end if; end $$;
/* Впускає власник, а якщо він дозволив — і ті, хто редагує */
create function app.hosts(tree uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m join public.trees t on t.id = m.tree_id where t.id = tree and m.user_id = auth.uid() and (m.role = 'owner' or (m.role = 'editor' and t.door = 'editor')))
$$;
create function app.must_host(tree uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin if not app.hosts(tree) then raise exception 'closed' using errcode = '42501'; end if; end $$;
/* Google не розрізняє крапок і «+щось» у своїх адресах */
create function app.mail_key(email text) returns text language sql immutable set search_path = '' as $$
  select case when split_part(e, '@', 2) in ('gmail.com', 'googlemail.com') then replace(split_part(split_part(e, '@', 1), '+', 1), '.', '') || '@gmail.com' else e end from (select lower(btrim(email)) as e) x
$$;
/* Пошта, яку підтвердив Google. Лише коли іншого входу в обліковий запис немає: реєстрація паролем пошти не перевіряє,
   тож чужий міг би зайняти її раніше за справжню людину. Пошту беремо з відповіді Google, а не з профілю: профіль людина міняє сама. */
create function app.proven(who uuid) returns text language sql stable security definer set search_path = '' as $$
  select lower(i.identity_data ->> 'email') from auth.identities i join auth.users u on u.id = i.user_id
  where i.user_id = who and i.provider = 'google' and i.identity_data ->> 'email_verified' = 'true' and coalesce(u.encrypted_password, '') = ''
    and (select count(*) from auth.identities x where x.user_id = who) = 1
$$;
/* Запис і з Google, і з чимось іще (пароль, друга пошта). Його міг завести чужий на пошту рідного, а рідний потім увійти туди ж через Google:
   впустивши такого, впустили б обох. Хто вже в дереві, того це не стосується */
create function app.mixed(who uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.identities i where i.user_id = who and i.provider = 'google')
    and ((select count(*) from auth.identities i where i.user_id = who) > 1 or exists (select 1 from auth.users u where u.id = who and coalesce(u.encrypted_password, '') <> ''))
$$;
/* Запити, які ще чекають. Кого тим часом додали за поштою, той увійде сам */
create function app.waiting(tree uuid) returns setof public.asks language sql stable security definer set search_path = '' as $$
  select a.* from public.asks a where a.tree_id = tree and not a.refused and not app.mixed(a.user_id)
    and not exists (select 1 from public.guests g where g.tree_id = tree and g.key = app.mail_key(app.proven(a.user_id)))
$$;

-- ---------- дерева: читають усі учасники, пишуть лише ті, хто редагує ----------
create or replace function public.create_tree(doc jsonb, person text) returns uuid language plpgsql security definer set search_path = '' as $$
declare made uuid;
begin
  if auth.uid() is null then raise exception 'closed' using errcode = '42501'; end if;
  if (select count(*) from public.members m where m.user_id = auth.uid() and m.role = 'owner') >= 10 then raise exception 'too many trees' using errcode = '54000'; end if;
  perform app.check_doc(doc);
  insert into public.trees (title, people, doc, updated_by) values (doc ->> 'title', app.people(doc), doc, auth.uid()) returning id into made;
  insert into public.members (tree_id, user_id, role, person) values (made, auth.uid(), 'owner', create_tree.person);
  insert into public.links (token, tree_id) values (app.fresh_token(), made);
  return made;
end $$;
create or replace function public.load_tree(tree uuid) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('doc', t.doc, 'seq', t.seq, 'role', m.role, 'person', m.person, 'host', app.hosts(tree))
  from public.trees t join public.members m on m.tree_id = t.id and m.user_id = auth.uid() where t.id = tree
$$;
create or replace function public.tree_head(tree uuid) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('seq', t.seq, 'by', case when t.updated_by is distinct from auth.uid() then app.name_of(t.updated_by) end, 'role', m.role, 'host', app.hosts(tree),
    'asks', case when app.hosts(tree) then (select json_build_object('n', count(*), 'name', (array_agg(app.name_of(w.user_id) order by w.at desc))[1]) from app.waiting(tree) w) end)
  from public.trees t join public.members m on m.tree_id = t.id and m.user_id = auth.uid() where t.id = tree
$$;
create or replace function public.save_tree(tree uuid, base int, doc jsonb, body jsonb) returns json language plpgsql security definer set search_path = '' as $$
declare cur public.trees; own boolean := coalesce(app.role_of(tree) = 'owner', false); put jsonb := save_tree.doc;
begin
  perform app.must_edit(tree);
  perform app.check_doc(put);
  select * into cur from public.trees t where t.id = tree for update;
  if cur.seq <> base then return json_build_object('stale', true, 'doc', cur.doc, 'seq', cur.seq, 'person', (select m.person from public.members m where m.tree_id = tree and m.user_id = auth.uid())); end if;
  -- Назва одна на всіх: її змінює лише власник
  if not own then put := jsonb_set(put, '{title}', to_jsonb(cur.title)); end if;
  update public.trees t set doc = put, title = put ->> 'title', people = app.people(put), seq = base + 1, updated_at = now(), updated_by = auth.uid() where t.id = tree;
  insert into public.changes (tree_id, seq, by, body) values (tree, base + 1, auth.uid(), save_tree.body);
  return json_build_object('seq', base + 1);
end $$;

-- ---------- хто в дереві ----------
/* Чужий запис і права, які змінив власник, решта не чіпає: інакше прибрали б і додали знову вже з іншими правами */
create function app.may_drop(tree uuid, g public.guests) returns boolean language sql stable security definer set search_path = '' as $$
  select app.role_of(tree) = 'owner' or (g.let_by = auth.uid() and g.role = (select t.fresh from public.trees t where t.id = tree))
$$;
/* Кого прибрали, того не впускає і його пошта у списку */
create or replace function public.remove_member(tree uuid, member uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.must(tree, member <> auth.uid());
  -- Дерево не лишається без власника
  if (select role from public.members m where m.tree_id = tree and m.user_id = member) = 'owner' then raise exception 'owner' using errcode = '42501'; end if;
  delete from public.members m where m.tree_id = tree and m.user_id = member;
  if found then delete from public.guests g where g.tree_id = tree and g.key = app.mail_key(app.proven(member)); end if;
end $$;
/* Пошти й посилання бачить лише той, хто впускає. invites — порожній: його чекає вкладка зі старою версією сайту */
create or replace function public.kin_of(tree uuid) returns json language plpgsql stable security definer set search_path = '' as $$
declare host boolean := app.hosts(tree);
begin
  perform app.must(tree);
  return (select json_build_object('host', host, 'door', t.door, 'fresh', t.fresh, 'invites', '[]'::json,
    'link', case when host then (select l.token from public.links l where l.tree_id = tree and l.live) end,
    'members', (select json_agg(json_build_object('id', m.user_id, 'name', app.name_of(m.user_id), 'role', m.role, 'person', m.person, 'me', m.user_id = auth.uid(), 'by', case when m.let_by is not null and m.let_by <> auth.uid() then app.name_of(m.let_by) end) order by m.joined_at) from public.members m where m.tree_id = tree),
    'guests', case when host then (select coalesce(json_agg(json_build_object('email', g.email, 'role', g.role, 'mine', app.may_drop(tree, g)) order by g.at, g.email), '[]'::json) from public.guests g where g.tree_id = tree) else '[]'::json end,
    'asks', case when host then (select coalesce(json_agg(json_build_object('id', w.user_id, 'name', app.name_of(w.user_id), 'email', coalesce(app.proven(w.user_id), u.email), 'sure', app.proven(w.user_id) is not null) order by w.at), '[]'::json) from app.waiting(tree) w join auth.users u on u.id = w.user_id) else '[]'::json end)
    from public.trees t where t.id = tree);
end $$;
create function public.set_role(tree uuid, who text, role text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.must(tree, true);
  if set_role.role is null or set_role.role not in ('viewer', 'editor') then raise exception 'bad role' using errcode = '22023'; end if;
  update public.members m set role = set_role.role where m.tree_id = tree and m.user_id::text = who and m.role <> 'owner';
  update public.guests g set role = set_role.role where g.tree_id = tree and g.key = app.mail_key(who);
end $$;
create function public.set_share(tree uuid, door text, fresh text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.must(tree, true);
  update public.trees t set door = set_share.door, fresh = set_share.fresh where t.id = tree;
end $$;
/* Вмикає нове посилання або вимикає нинішнє */
create function public.set_link(tree uuid, live boolean) returns text language plpgsql security definer set search_path = '' as $$
declare made text;
begin
  perform app.must(tree, true);
  perform 1 from public.trees t where t.id = tree for update;
  update public.links l set live = false where l.tree_id = tree and l.live;
  if set_link.live then insert into public.links (token, tree_id) values (app.fresh_token(), tree) returning token into made; end if;
  return made;
end $$;
create function public.add_guests(tree uuid, emails jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare e text; kind text;
begin
  perform app.must_host(tree);
  select t.fresh into kind from public.trees t where t.id = tree for update;
  for e in select distinct lower(btrim(x)) from jsonb_array_elements_text(emails) x loop
    if char_length(e) > 254 or e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'bad email' using errcode = '22023'; end if;
    if exists (select 1 from public.members m where m.tree_id = tree and app.mail_key(app.proven(m.user_id)) = app.mail_key(e)) then continue; end if;
    insert into public.guests (tree_id, key, email, role, let_by) values (tree, app.mail_key(e), e, kind, auth.uid()) on conflict do nothing;
  end loop;
  if (select count(*) from public.guests g where g.tree_id = tree) > 200 then raise exception 'too many guests' using errcode = '54000'; end if;
end $$;
create function public.drop_guest(tree uuid, email text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.must_host(tree);
  delete from public.guests g where g.tree_id = tree and g.key = app.mail_key(drop_guest.email) and app.may_drop(tree, g);
end $$;
/* Впустити того, хто просив, або відмовити */
create function public.admit(tree uuid, who uuid, yes boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.must_host(tree);
  if yes then
    if app.mixed(who) then raise exception 'mixed account' using errcode = '42501'; end if;
    delete from public.asks a where a.tree_id = tree and a.user_id = who;
    if found then insert into public.members (tree_id, user_id, role, let_by) select tree, who, t.fresh, auth.uid() from public.trees t where t.id = tree on conflict do nothing;
      delete from public.guests g where g.tree_id = tree and g.key = app.mail_key(app.proven(who));
    end if;
  else update public.asks a set refused = true, at = now() where a.tree_id = tree and a.user_id = who; end if;
end $$;

-- ---------- за посиланням ----------
/* Без входу видно лише, чи посилання діє: ні назви, ні людей */
create or replace function public.invite_info(token text) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('title', '') from public.links l where l.token = invite_info.token and l.live
$$;
/* in — уже в дереві або щойно впущено за поштою; new — можна попросити; waiting — чекає; refused — відмовили; off — посилання не діє; mixed — запис і з паролем, і з Google */
create function public.knock(token text, ask boolean default false) returns json language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); tid uuid; alive boolean; g public.guests; a public.asks;
begin
  if me is null then raise exception 'closed' using errcode = '42501'; end if;
  select l.tree_id, l.live into tid, alive from public.links l where l.token = knock.token;
  -- Особисті посилання, які роздавали раніше, ведуть у дерево лише тих, хто вже там
  if tid is null then select i.tree_id, false into tid, alive from public.invites i where i.token_hash = app.hash(knock.token); end if;
  if tid is not null and app.role_of(tid) is null and alive then
    delete from public.guests x where x.tree_id = tid and x.key = app.mail_key(app.proven(me)) returning * into g;
    if g.key is not null then
      insert into public.members (tree_id, user_id, role, let_by) values (tid, me, g.role, g.let_by);
      delete from public.asks x where x.tree_id = tid and x.user_id = me;
    end if;
  end if;
  if app.role_of(tid) is not null then return (select json_build_object('state', 'in', 'tree', tid, 'person', m.person) from public.members m where m.tree_id = tid and m.user_id = me); end if;
  if alive is not true then return json_build_object('state', 'off'); end if;
  if app.mixed(me) then return json_build_object('state', 'mixed'); end if;
  select * into a from public.asks x where x.tree_id = tid and x.user_id = me for update;
  -- Після відмови попросити знову можна наступного дня
  if knock.ask and (a.user_id is null or (a.refused and a.at < now() - interval '1 day')) then
    if (select count(*) from public.asks x where x.tree_id = tid and not x.refused) >= 100 then raise exception 'too many asks' using errcode = '54000'; end if;
    insert into public.asks (tree_id, user_id) values (tid, me) on conflict (tree_id, user_id) do update set refused = false, at = now();
    return json_build_object('state', 'waiting');
  end if;
  return json_build_object('state', case when a.user_id is null then 'new' when a.refused and a.at < now() - interval '1 day' then 'new' when a.refused then 'refused' else 'waiting' end);
end $$;
/* Для вкладок зі старою версією сайту: лише тим, хто вже в дереві */
create or replace function public.join_tree(token text) returns uuid language plpgsql security definer set search_path = '' as $$
declare tid uuid;
begin
  if auth.uid() is null then raise exception 'closed' using errcode = '42501'; end if;
  select coalesce((select l.tree_id from public.links l where l.token = join_tree.token), (select i.tree_id from public.invites i where i.token_hash = app.hash(join_tree.token))) into tid;
  return case when app.role_of(tid) is not null then tid end;
end $$;
-- Особисті посилання впускали одразу, без згоди власника: більше їх не робимо
drop function public.invite(uuid, text, text);
drop function public.revoke_invite(uuid, uuid);

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema app from public, anon, authenticated;
grant execute on function public.my_trees(), public.create_tree(jsonb, text), public.load_tree(uuid), public.tree_head(uuid), public.save_tree(uuid, int, jsonb, jsonb), public.delete_tree(uuid), public.authors_of(uuid),
  public.sit_as(uuid, text), public.kin_of(uuid), public.remove_member(uuid, uuid), public.join_tree(text), public.knock(text, boolean),
  public.set_role(uuid, text, text), public.set_share(uuid, text, text), public.set_link(uuid, boolean), public.add_guests(uuid, jsonb), public.drop_guest(uuid, text), public.admit(uuid, uuid, boolean) to authenticated;
grant execute on function public.invite_info(text) to anon, authenticated;
grant execute on function app.role_of(uuid), app.edits(uuid) to authenticated;

-- ---------- скани: читають учасники, змінюють лише ті, хто редагує ----------
drop policy "scans: учасники додають" on storage.objects;
drop policy "scans: учасники замінюють" on storage.objects;
drop policy "scans: учасники прибирають" on storage.objects;
create policy "scans: редактори додають" on storage.objects for insert to authenticated with check (bucket_id = 'scans' and app.edits(((storage.foldername(name))[1])::uuid));
create policy "scans: редактори замінюють" on storage.objects for update to authenticated using (bucket_id = 'scans' and app.edits(((storage.foldername(name))[1])::uuid));
create policy "scans: редактори прибирають" on storage.objects for delete to authenticated using (bucket_id = 'scans' and app.edits(((storage.foldername(name))[1])::uuid));
