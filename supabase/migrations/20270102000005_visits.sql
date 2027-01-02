-- Visitor numbers, kept in our own database. No names, emails, accounts or internet addresses are stored here.
-- How people are counted without giving them an ID: each browser remembers the day it last came, and sends that with its
-- first page of a new day. Someone is a new face in a period when that day is empty or falls before the period.
create table public.visits (
  id bigint generated always as identity primary key,
  at timestamptz not null default clock_timestamp(),
  visit uuid not null, -- random, and replaced after 30 quiet minutes
  kind text not null check (kind in ('view','time','open','share','vote','voted','ask','signin')),
  path text not null check (path ~ '^/[a-zA-Z0-9/_-]{0,119}$'),
  label text check (char_length(label) <= 20),
  secs int check (secs between 1 and 1800),
  first_today boolean not null default false, last_day date,
  source text check (char_length(source) <= 60), device text check (char_length(device) <= 20), country text check (country ~ '^[A-Z]{2}$')
);
create index on public.visits (at);
alter table public.visits enable row level security; revoke all on public.visits from anon, authenticated;
revoke all on sequence public.visits_id_seq from anon, authenticated;

create function private.mv_day(ts timestamptz) returns date
language sql immutable set search_path = '' as $$ select (ts at time zone 'Indian/Maldives')::date $$;

-- Only our server calls this. Bad rows are skipped, and a flood is ignored instead of filling the database.
create function public.add_visits(p_rows jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare r jsonb; today date := private.mv_day(clock_timestamp()); d date;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 30 then return; end if;
  if (select count(*) from public.visits where at > clock_timestamp() - interval '1 minute') > 3000 then return; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    begin
      d := (r->>'last_day')::date;
      if d >= today then d := null; end if;
      insert into public.visits (visit, kind, path, label, secs, first_today, last_day, source, device, country)
      values ((r->>'visit')::uuid, r->>'kind', r->>'path', r->>'label', (r->>'secs')::int,
        r->>'kind' = 'view' and coalesce((r->>'first_today')::boolean, false), d, r->>'source', r->>'device', r->>'country');
    exception when others then null; end;
  end loop;
end $$;

-- Rows live 90 days, and never more than 600,000 of them (roughly 100 MB of the free 500 MB).
create function private.clean_visits() returns void
language sql security definer set search_path = '' as $$
  delete from public.visits where at < now() - interval '90 days'
    or id <= (select id from public.visits order by id desc offset 600000 limit 1) $$;
select cron.schedule('clean-visits', '20 21 * * *', 'select private.clean_visits()');

create function public.admin_visits(p_days int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare today date := private.mv_day(clock_timestamp()); n int := least(greatest(coalesce(p_days, 7), 1), 90); s date := today - n + 1;
  t0 timestamptz := s::timestamp at time zone 'Indian/Maldives'; b0 timestamptz := (s - n)::timestamp at time zone 'Indian/Maldives'; r jsonb;
begin
  perform private.require_admin();
  with v as materialized (select * from public.visits where at >= t0),
  one as materialized (
    select visit, min(at) at, count(*) filter (where kind = 'view') views, coalesce(sum(secs), 0) secs,
      bool_or(kind in ('open','share','vote','ask')) acted, (array_agg(source order by id) filter (where source is not null))[1] source,
      (array_agg(device order by id))[1] device, (array_agg(country order by id) filter (where country is not null))[1] country,
      bool_or(kind = 'view' and path ~ '^/apps/.') app, bool_or(kind = 'open') opened, bool_or(kind = 'vote') vote,
      bool_or(kind = 'voted') voted, bool_or(kind = 'ask') ask, bool_or(kind = 'signin') signin
    from v group by visit)
  select jsonb_build_object(
    'since', (select min(at) from public.visits),
    'now', (select count(distinct visit) from public.visits where at > clock_timestamp() - interval '5 minutes'),
    'people', (select count(*) from v where first_today and (last_day is null or last_day < s)),
    'new', (select count(*) from v where first_today and last_day is null),
    -- Only when the period before is fully covered, so a fresh start never looks like growth.
    'people_before', case when (select min(at) from public.visits) <= b0 then
      (select count(*) from public.visits where at >= b0 and at < t0 and first_today and (last_day is null or last_day < s - n)) end,
    'visits', (select count(*) from one), 'views', (select coalesce(sum(views), 0) from one),
    'left', (select count(*) from one where views <= 1 and not acted),
    'secs', (select percentile_cont(0.5) within group (order by secs)::int from one),
    'accounts', (select count(*) from auth.users where created_at >= t0),
    'votes', (select count(*) from public.votes where created_at >= t0),
    'sent', (select count(*) from public.apps where created_at >= t0 and not spotted),
    'chart', case when n = 1 then
      (select jsonb_agg(jsonb_build_object('at', h, 'n', (select count(*) from one where extract(hour from at at time zone 'Indian/Maldives') = h)) order by h) from generate_series(0, 23) h)
    else (select jsonb_agg(jsonb_build_object('at', d::date, 'n', coalesce(c.n, 0)) order by d) from generate_series(s, today, interval '1 day') d
      left join (select private.mv_day(at) as on_day, count(*) n from v where first_today group by 1) c on c.on_day = d::date) end,
    'hours', (select jsonb_agg(jsonb_build_object('at', h, 'n', (select count(*) from one where extract(hour from at at time zone 'Indian/Maldives') = h)) order by h) from generate_series(0, 23) h),
    'steps', (select jsonb_build_object('app', count(*) filter (where app), 'opened', count(*) filter (where opened), 'vote', count(*) filter (where vote),
      'ask', count(*) filter (where ask), 'signin', count(*) filter (where signin), 'voted', count(*) filter (where voted)) from one),
    'sources', (select jsonb_agg(x) from (select coalesce(source, 'Direct or unknown') name, count(*) n from one group by 1 order by 2 desc, 1 limit 10) x),
    'devices', (select jsonb_agg(x) from (select coalesce(device, 'Unknown') name, count(*) n from one group by 1 order by 2 desc, 1) x),
    'countries', (select jsonb_agg(x) from (select coalesce(country, '') name, count(*) n from one group by 1 order by 2 desc, 1 limit 10) x),
    'shares', (select jsonb_agg(x) from (select coalesce(label, 'Other') name, count(*) n from v where kind = 'share' group by 1 order by 2 desc, 1) x),
    'pages', (select jsonb_agg(x) from (select path name, count(*) filter (where kind = 'view') n,
        (coalesce(sum(secs), 0) / greatest(count(*) filter (where kind = 'view'), 1))::int secs
      from v group by path having count(*) filter (where kind = 'view') > 0 order by 2 desc, 1 limit 12) x),
    'apps', (select jsonb_agg(x) from (select a.name, a.slug, coalesce(e.views, 0) views, coalesce(e.opens, 0) opens,
        (select count(*) from public.votes w where w.app_id = a.id and w.created_at >= t0) votes
      from public.apps a left join (select path, count(*) filter (where kind = 'view') views, count(*) filter (where kind = 'open') opens from v group by path) e on e.path = '/apps/' || a.slug
      where private.is_live(a) order by 3 desc, 4 desc, 1 limit 50) x)
  ) into r;
  return r;
end $$;

revoke execute on function private.mv_day(timestamptz), private.clean_visits() from public, anon, authenticated;
revoke execute on function public.add_visits(jsonb), public.admin_visits(int) from public, anon, authenticated;
grant execute on function public.add_visits(jsonb) to service_role;
grant execute on function public.admin_visits(int) to authenticated;
