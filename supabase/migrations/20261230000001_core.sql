-- RaajjeBuilds core schema.
-- Rule: browsers never touch tables. Everything goes through the functions below,
-- and row-level security is on for every table as a second lock.

create extension if not exists pg_cron;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges revoke execute on functions from public;

------------------------------------------------------------------ helpers
create function private.clean_text(t text, multiline boolean default false) returns text
language sql immutable set search_path = '' as $$
  select nullif(btrim(
    case when multiline then
      regexp_replace(regexp_replace(regexp_replace(x, E'\r\n?', E'\n', 'g'), E'[ \t]+', ' ', 'g'), E'\n{3,}', E'\n\n', 'g')
    else regexp_replace(x, '\s+', ' ', 'g') end, E' \n\t'), '')
  from (select regexp_replace(coalesce(t, ''),
    -- control characters, zero-width characters and direction overrides
    '[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]', '', 'g') as x) s
$$;

create function private.valid_url(u text) returns boolean
language sql immutable set search_path = '' as $$
  select u is not null and char_length(u) <= 500
    and u ~* '^https?://[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z][a-z0-9-]*[a-z0-9](:[0-9]{1,5})?([/?#][^\s<>"''\\]*)?$'
    and u !~* '^https?://[^/?#]*\.(local|localhost|internal|test|invalid)([:/?#]|$)'
$$;

create function private.week_start_ts(d date) returns timestamptz
language sql immutable as $$ select d::timestamp at time zone 'Indian/Maldives' $$;
create function private.week_end_ts(d date) returns timestamptz
language sql immutable as $$ select (d + 7)::timestamp at time zone 'Indian/Maldives' $$;

-- The Friday (Maldives date) that a moment belongs to.
create function private.week_of(ts timestamptz) returns date
language sql immutable as $$
  select x.d - ((extract(isodow from x.d)::int + 2) % 7)
  from (select (ts at time zone 'Indian/Maldives')::date as d) x
$$;

------------------------------------------------------------------ tables
create table public.settings (
  id boolean primary key default true check (id),
  first_week date not null default '2027-01-08' check (extract(isodow from first_week) = 5),
  new_year boolean not null default true,
  submissions_open boolean not null default true,
  next_first50 int not null default 1
);
insert into public.settings default values;

create table public.admin_emails (email text primary key check (email = lower(email)));

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9-]{2,50}$'),
  display_name text not null check (char_length(display_name) between 2 and 60),
  island text check (char_length(island) <= 60),
  socials jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.talent_optins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  confirmed_18 boolean not null check (confirmed_18),
  created_at timestamptz not null default now()
);

create table public.blocked_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reason text, created_at timestamptz not null default now()
);

create table public.apps (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text unique check (slug ~ '^[a-z0-9-]{1,60}$'),
  name text not null check (char_length(name) between 2 and 50),
  url text not null check (private.valid_url(url)),
  tagline text not null check (char_length(tagline) between 5 and 80),
  story text not null check (char_length(story) between 20 and 3000),
  category text not null check (category in ('business','community','education','entertainment','finance','food','games','government','health','news','productivity','shopping','tools','transport','travel','other')),
  logo text not null,
  screenshots text[] not null check (cardinality(screenshots) between 1 and 5),
  builder_name text not null check (char_length(builder_name) between 2 and 60),
  socials jsonb not null default '{}',
  island text check (char_length(island) <= 60),
  permission_confirmed_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','hidden')),
  reject_reason text check (char_length(reject_reason) <= 500),
  launch_week date check (launch_week is null or extract(isodow from launch_week) = 5),
  first50_no int unique check (first50_no between 1 and 50),
  vote_count int not null default 0 check (vote_count >= 0),
  week_votes int not null default 0 check (week_votes >= 0), -- votes cast inside the launch week
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  check (status <> 'approved' or (launch_week is not null and slug is not null))
);
create index on public.apps (owner_id);
create index on public.apps (launch_week) where status = 'approved';

-- The primary key is what makes a double vote impossible.
create table public.votes (
  app_id uuid not null references public.apps(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  account_created_at timestamptz,
  primary key (app_id, user_id)
);
create index on public.votes (user_id);
create index on public.votes (app_id, created_at);

-- First moment each app reached each count. Used to break ties.
create table public.milestones (
  app_id uuid not null references public.apps(id) on delete cascade,
  scope text not null check (scope in ('week','all')),
  count int not null,
  reached_at timestamptz not null,
  primary key (app_id, scope, count)
);

create table public.weeks (week_start date primary key, closed_at timestamptz not null default now());
create table public.weekly_results (
  week_start date not null references public.weeks(week_start) on delete cascade,
  app_id uuid not null references public.apps(id) on delete cascade,
  rank int not null, votes int not null, reached_at timestamptz,
  primary key (week_start, app_id)
);
create index on public.weekly_results (app_id);
create table public.badges (
  app_id uuid not null references public.apps(id) on delete cascade,
  kind text not null check (kind in ('weekly-1','weekly-2','weekly-3','first-50','island')),
  week_start date,
  awarded_at timestamptz not null default now(),
  primary key (app_id, kind)
);

create table public.reports (
  id bigint generated always as identity primary key,
  app_id uuid not null references public.apps(id) on delete cascade,
  reporter_id uuid references auth.users(id) on delete set null,
  reason text not null check (reason in ('scam','not-theirs','broken','offensive','privacy','other')),
  details text check (char_length(details) <= 1000),
  created_at timestamptz not null default now(), resolved_at timestamptz
);
create table public.flags (
  id bigint generated always as identity primary key,
  app_id uuid not null references public.apps(id) on delete cascade,
  kind text not null check (kind in ('spike','new-accounts')),
  detail text not null, created_at timestamptz not null default now(), resolved_at timestamptz
);
create table public.nominations (
  id bigint generated always as identity primary key,
  builder_name text not null check (char_length(builder_name) between 2 and 80),
  link text check (link is null or private.valid_url(link)),
  why text not null check (char_length(why) between 10 and 1000),
  is_self boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.attempts (
  user_id uuid references auth.users(id) on delete cascade,
  action text not null, at timestamptz not null default clock_timestamp()
);
create index on public.attempts (user_id, action, at);
create index on public.attempts (action, at);
create table public.admin_log (
  id bigint generated always as identity primary key,
  admin_id uuid references auth.users(id) on delete set null,
  action text not null, target text, detail jsonb, at timestamptz not null default now()
);
create table public.error_log (
  id bigint generated always as identity primary key,
  message text not null, path text, at timestamptz not null default now()
);

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
revoke all on all sequences in schema public from anon, authenticated;

-- Second lock: even if a table is opened by mistake later, people only see their own rows.
create policy own_apps on public.apps for select to authenticated using (owner_id = (select auth.uid()));
create policy own_votes on public.votes for select to authenticated using (user_id = (select auth.uid()));
create policy own_profile on public.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy own_talent on public.talent_optins for select to authenticated using (user_id = (select auth.uid()));

------------------------------------------------------------------ who is asking
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u join public.admin_emails e on e.email = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
      and not exists (select 1 from public.blocked_users b where b.user_id = u.id))
$$;
create function private.require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
end $$;
create function private.is_blocked(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocked_users where user_id = uid) $$;

-- Counts attempts per person. Never uses IP addresses: many homes and islands share one.
create function private.allow(uid uuid, act text, max_n int, win interval) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtextextended(coalesce(uid::text, 'anon') || act, 7));
  select count(*) into n from public.attempts
    where action = act and at > clock_timestamp() - win and user_id is not distinct from uid;
  if n >= max_n then return false; end if;
  insert into public.attempts (user_id, action) values (uid, act);
  return true;
end $$;

------------------------------------------------------------------ voting
create function private.is_live(a public.apps) returns boolean
language sql stable set search_path = '' as $$
  select a.status = 'approved' and private.week_start_ts(a.launch_week) <= clock_timestamp() $$;

create function private.before_vote() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a public.apps;
begin
  -- Locks the app row first, so votes on one app are counted strictly one after another.
  select * into a from public.apps where id = new.app_id for update;
  if not found or not private.is_live(a) then raise exception 'not_live'; end if;
  if a.owner_id = new.user_id then raise exception 'own_app'; end if;
  if private.is_blocked(new.user_id) then raise exception 'blocked'; end if;
  new.created_at := clock_timestamp();
  select u.created_at into new.account_created_at from auth.users u where u.id = new.user_id;
  return new;
end $$;
create trigger before_vote before insert on public.votes for each row execute function private.before_vote();

create function private.after_vote() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a public.apps;
begin
  if tg_op = 'INSERT' then
    update public.apps set vote_count = vote_count + 1,
      week_votes = week_votes + (new.created_at < private.week_end_ts(launch_week))::int where id = new.app_id returning * into a;
    insert into public.milestones values (a.id, 'all', a.vote_count, new.created_at) on conflict do nothing;
    if new.created_at < private.week_end_ts(a.launch_week) then
      insert into public.milestones values (a.id, 'week', a.week_votes, new.created_at) on conflict do nothing;
    end if;
  else
    update public.apps set vote_count = vote_count - 1,
      week_votes = week_votes - (old.created_at < private.week_end_ts(launch_week))::int where id = old.app_id;
  end if;
  return null;
end $$;
create trigger after_vote after insert or delete on public.votes for each row execute function private.after_vote();
create function private.no_vote_edits() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'votes cannot be edited'; end $$;
create trigger no_vote_edits before update on public.votes for each row execute function private.no_vote_edits();

-- After fake votes are removed, counts and tie-break times are worked out again from the votes that remain.
create function private.rebuild_milestones(aid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.apps where id = aid for update;
  delete from public.milestones where app_id = aid;
  insert into public.milestones
    select aid, 'all', row_number() over (order by created_at), created_at from public.votes where app_id = aid;
  insert into public.milestones
    select aid, 'week', row_number() over (order by v.created_at), v.created_at
    from public.votes v join public.apps a on a.id = v.app_id
    where v.app_id = aid and v.created_at >= private.week_start_ts(a.launch_week) and v.created_at < private.week_end_ts(a.launch_week);
  update public.apps set vote_count = (select count(*) from public.votes where app_id = aid),
    week_votes = (select count(*) from public.milestones where app_id = aid and scope = 'week') where id = aid;
end $$;

create function public.cast_vote(p_app uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int; w int;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  if not private.allow(uid, 'vote', 30, interval '1 minute') then
    return jsonb_build_object('ok', false, 'error', 'slow_down'); end if;
  begin
    insert into public.votes (app_id, user_id) values (p_app, uid);
  exception
    when unique_violation then null; -- already voted: stays exactly one vote
    when raise_exception then return jsonb_build_object('ok', false, 'error', sqlerrm);
  end;
  select vote_count, week_votes into n, w from public.apps where id = p_app;
  return jsonb_build_object('ok', true, 'voted', true, 'votes', n, 'week_votes', w);
end $$;

create function public.remove_vote(p_app uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int; w int;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  if not private.allow(uid, 'vote', 30, interval '1 minute') then
    return jsonb_build_object('ok', false, 'error', 'slow_down'); end if;
  perform 1 from public.apps where id = p_app for update;
  delete from public.votes where app_id = p_app and user_id = uid;
  select vote_count, week_votes into n, w from public.apps where id = p_app;
  return jsonb_build_object('ok', true, 'voted', false, 'votes', n, 'week_votes', w);
end $$;

-- What the signed-in person needs to see on public pages. Returns only their own data.
create function public.me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'admin', private.is_admin(),
    'blocked', private.is_blocked(auth.uid()),
    'handle', (select handle from public.profiles where user_id = auth.uid()),
    'voted', coalesce((select jsonb_agg(app_id) from public.votes where user_id = auth.uid()), '[]'),
    'owns', coalesce((select jsonb_agg(id) from public.apps where owner_id = auth.uid()), '[]')) end
$$;

------------------------------------------------------------------ weekly closing
create function private.week_standing(w date)
returns table (app_id uuid, rank int, votes int, reached_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, row_number() over (order by s.n desc, m.reached_at nulls last, s.approved_at, s.id)::int, s.n, m.reached_at
  from (select a.id, a.approved_at, a.week_votes as n
        from public.apps a where a.status = 'approved' and a.launch_week = w) s
  left join public.milestones m on m.app_id = s.id and m.scope = 'week' and m.count = s.n
$$;

create function private.close_week(w date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if clock_timestamp() < private.week_end_ts(w) then raise exception 'week_still_open'; end if;
  perform pg_advisory_xact_lock(4801);
  if exists (select 1 from public.weeks where week_start = w) then return; end if;
  -- Waits for any vote still being counted at the last second.
  perform 1 from public.apps where launch_week = w order by id for update;
  insert into public.weeks (week_start) values (w);
  insert into public.weekly_results (week_start, app_id, rank, votes, reached_at)
    select w, s.app_id, s.rank, s.votes, s.reached_at from private.week_standing(w) s;
  insert into public.badges (app_id, kind, week_start)
    select r.app_id, 'weekly-' || r.rank, w from public.weekly_results r
    where r.week_start = w and r.rank <= 3 and r.votes > 0 on conflict do nothing;
end $$;

create function private.close_due_weeks() returns void
language plpgsql security definer set search_path = '' as $$
declare w date;
begin
  for w in select d::date from public.settings s,
      generate_series(s.first_week, private.week_of(clock_timestamp()) - 7, interval '7 days') d
      where not exists (select 1 from public.weeks where week_start = d::date) order by 1
  loop perform private.close_week(w); end loop;
end $$;

create function private.scan_votes() returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.flags (app_id, kind, detail)
  select app_id, 'spike', n || ' votes in the last hour, usually about ' || round(usual, 1)
  from (select app_id, count(*) filter (where created_at > now() - interval '1 hour') n,
          count(*) filter (where created_at <= now() - interval '1 hour') / 24.0 usual
        from public.votes where created_at > now() - interval '25 hours' group by app_id) x
  where n >= 25 and n > 5 * usual
    and not exists (select 1 from public.flags f where f.app_id = x.app_id and f.kind = 'spike' and f.created_at > now() - interval '12 hours');
  insert into public.flags (app_id, kind, detail)
  select app_id, 'new-accounts', fresh || ' of ' || n || ' votes today came from accounts made less than 10 minutes before voting (site average ' || round(100 * avg_share) || '%)'
  from (select app_id, count(*) n, count(*) filter (where created_at - account_created_at < interval '10 minutes') fresh,
          (sum(count(*) filter (where created_at - account_created_at < interval '10 minutes')) over ()) / sum(count(*)) over () avg_share
        from public.votes where created_at > now() - interval '24 hours' group by app_id) x
  where n >= 20 and fresh::numeric / n >= 0.7 and (fresh::numeric / n > avg_share + 0.2 or n >= 60)
    and not exists (select 1 from public.flags f where f.app_id = x.app_id and f.kind = 'new-accounts' and f.created_at > now() - interval '12 hours');
  delete from public.attempts where at < now() - interval '2 days';
  delete from public.error_log where at < now() - interval '30 days';
end $$;

-- Friday 00:00 in the Maldives is Thursday 19:00 UTC. The 5-minute job is a safety net.
select cron.schedule('close-week', '0 19 * * 4', 'select private.close_due_weeks()');
select cron.schedule('close-week-safety', '*/5 * * * *', 'select private.close_due_weeks()');
select cron.schedule('scan-votes', '*/10 * * * *', 'select private.scan_votes()');
