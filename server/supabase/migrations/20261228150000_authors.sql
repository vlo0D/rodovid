-- Хто додав людину: беремо з журналу змін, тож видно й тих, кого додали до цієї функції.
-- Дивимося найпершу дію над людиною. Якщо це не створення, вона була вже в завантаженому дереві й автора немає.
create function public.authors_of(tree uuid) returns json language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.must(tree);
  return (select coalesce(json_object_agg(f.person, json_build_object('name', app.name_of(f.by), 'me', f.by = auth.uid(), 'at', f.at)), '{}'::json) from (
    select distinct on (op ->> 'id') op ->> 'id' as person, c.by, c.at, coalesce(op -> 'before', 'null'::jsonb) = 'null'::jsonb and op ? 'after' as made
    from public.changes c
      cross join lateral jsonb_array_elements(case when jsonb_typeof(c.body) = 'array' then c.body else '[]'::jsonb end) with ordinality s(cs, i)
      cross join lateral jsonb_array_elements(case when jsonb_typeof(s.cs -> 'ops') = 'array' then s.cs -> 'ops' else '[]'::jsonb end) with ordinality o(op, j)
    where c.tree_id = tree and op ->> 'table' = 'persons' and op ->> 'id' is not null
    order by op ->> 'id', c.seq, s.i, o.j) f
  where f.made and f.by is not null);
end $$;
revoke execute on function public.authors_of(uuid) from public, anon, authenticated;
grant execute on function public.authors_of(uuid) to authenticated;
