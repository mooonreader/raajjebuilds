-- Voting never closes and apps go live as soon as they are approved.
-- Takes out weekly rounds and First 50. Each month the ten apps with the most new votes are scored by the team, and one is announced.

do $$ begin
  if exists (select 1 from public.weekly_results) or exists (select 1 from public.badges where kind not in ('island','first-50')) then
    raise exception 'weekly results exist, export them first'; end if;
  perform cron.unschedule(jobname) from cron.job where jobname in ('close-week', 'close-week-safety');
end $$;

drop function private.close_due_weeks(), private.close_week(date), private.week_standing(date), private.top10(),
  public.admin_review(uuid, text, date, text), public.admin_settings(date, boolean, boolean);
drop table public.weekly_results, public.weeks, public.milestones;

delete from public.badges where kind <> 'island';
alter table public.badges drop constraint badges_kind_check, drop column week_start, add constraint badges_kind_check check (kind = 'island');
alter table public.apps drop constraint if exists apps_check;
alter table public.apps drop column launch_week, drop column first50_no, drop column week_votes;
alter table public.apps add constraint approved_is_complete check (status <> 'approved' or (slug is not null and approved_at is not null));
create index on public.apps (vote_count desc) where status = 'approved';
alter table public.settings drop column first_week, drop column new_year, drop column next_first50,
  add column ads_on boolean not null default false, add column first_month date not null default '2027-01-01',
  add column vote_weight int not null default 0 check (vote_weight between 0 and 100);

drop function private.week_start_ts(date), private.week_end_ts(date), private.week_of(timestamptz);

-- First moment each app reached each count. Used to break ties.
create table public.milestones (
  app_id uuid not null references public.apps(id) on delete cascade,
  count int not null, reached_at timestamptz not null, primary key (app_id, count)
);
-- One row per finished month. The winner is written only when an admin announces it.
create table public.months (
  month date primary key, closed_at timestamptz not null default now(), announced_at timestamptz,
  winner_id uuid references public.apps(id) on delete set null, winner_name text
);
-- The ten apps with the most votes cast that month, and the team's scores out of 10.
create table public.shortlist (
  month date not null references public.months(month) on delete cascade, app_id uuid not null references public.apps(id) on delete cascade,
  votes int not null, reached_at timestamptz not null,
  creativity smallint check (creativity between 0 and 10), idea smallint check (idea between 0 and 10),
  useful smallint check (useful between 0 and 10), made smallint check (made between 0 and 10),
  primary key (month, app_id)
);
create index on public.shortlist (app_id);
create index on public.months (winner_id);
alter table public.milestones enable row level security; revoke all on public.milestones from anon, authenticated;
alter table public.months enable row level security; revoke all on public.months from anon, authenticated;
alter table public.shortlist enable row level security; revoke all on public.shortlist from anon, authenticated;

------------------------------------------------------------------ voting
create or replace function private.is_live(a public.apps) returns boolean
language sql stable set search_path = '' as $$ select a.status = 'approved' $$;

create or replace function private.after_vote() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if tg_op = 'INSERT' then
    update public.apps set vote_count = vote_count + 1 where id = new.app_id returning vote_count into n;
    insert into public.milestones values (new.app_id, n, new.created_at) on conflict do nothing;
  else
    update public.apps set vote_count = vote_count - 1 where id = old.app_id;
  end if;
  return null;
end $$;

create or replace function private.rebuild_milestones(aid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.apps where id = aid for update;
  delete from public.milestones where app_id = aid;
  insert into public.milestones select aid, row_number() over (order by created_at), created_at from public.votes where app_id = aid;
  update public.apps set vote_count = (select count(*) from public.votes where app_id = aid) where id = aid;
end $$;

create or replace function public.cast_vote(p_app uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int;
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
  select vote_count into n from public.apps where id = p_app;
  return jsonb_build_object('ok', true, 'voted', true, 'votes', n);
end $$;

create or replace function public.remove_vote(p_app uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  if not private.allow(uid, 'vote', 30, interval '1 minute') then
    return jsonb_build_object('ok', false, 'error', 'slow_down'); end if;
  perform 1 from public.apps where id = p_app for update;
  delete from public.votes where app_id = p_app and user_id = uid;
  select vote_count into n from public.apps where id = p_app;
  return jsonb_build_object('ok', true, 'voted', false, 'votes', n);
end $$;

-- The one ranking: most votes first. A tie goes to the app that got there first.
create function private.ranked() returns table (app_id uuid, rank int, votes int, reached_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, row_number() over (order by a.vote_count desc, m.reached_at nulls last, a.approved_at, a.id)::int, a.vote_count, m.reached_at
  from public.apps a left join public.milestones m on m.app_id = a.id and m.count = a.vote_count
  where private.is_live(a)
$$;

-- Months run on Maldives time. The first one also counts votes from before it began.
create function private.month_start(m date) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case when m <= (select first_month from public.settings) then '-infinity'::timestamptz else m::timestamp at time zone 'Indian/Maldives' end
$$;
create function private.month_end(m date) returns timestamptz
language sql immutable set search_path = '' as $$ select (m + interval '1 month')::timestamp at time zone 'Indian/Maldives' $$;
create function private.this_month() returns date
language sql stable set search_path = '' as $$ select date_trunc('month', clock_timestamp() at time zone 'Indian/Maldives')::date $$;

-- Picks the ten. Keeps scores already given, so it can run again after fake votes are removed.
create function private.fill_shortlist(m date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  create temp table picks on commit drop as
    select a.id, count(*)::int votes, max(v.created_at) reached_at
    from public.apps a join public.votes v on v.app_id = a.id and v.created_at >= private.month_start(m) and v.created_at < private.month_end(m)
    where private.is_live(a) and a.approved_at < private.month_end(m) and not exists (select 1 from public.months w where w.winner_id = a.id)
    group by a.id order by 2 desc, 3, a.id limit 10;
  delete from public.shortlist s where s.month = m and s.app_id not in (select id from picks);
  insert into public.shortlist (month, app_id, votes, reached_at) select m, id, votes, reached_at from picks
    on conflict (month, app_id) do update set votes = excluded.votes, reached_at = excluded.reached_at;
  drop table picks;
end $$;

create function private.close_months() returns void
language plpgsql security definer set search_path = '' as $$
declare m date := (select first_month from public.settings);
begin
  perform pg_advisory_xact_lock(4801);
  while m < private.this_month() loop
    insert into public.months (month) values (m) on conflict do nothing;
    if found then perform private.fill_shortlist(m); end if;
    m := (m + interval '1 month')::date;
  end loop;
end $$;
select cron.schedule('close-months', '*/5 * * * *', 'select private.close_months()');

-- Votes choose the ten and the team's scores choose the winner. If vote_weight is ever raised, votes are worth that many points (the most voted app gets all of them) and the team's scores are worth the rest.
create function private.month_board(p_month date) returns table (app_id uuid, name text, slug text, url text, votes int, creativity int, idea int, useful int, made int, live boolean, total numeric, rank int)
language sql stable security definer set search_path = '' as $$
  select x.app_id, x.name, x.slug, x.url, x.votes, x.creativity, x.idea, x.useful, x.made, x.live, x.total, row_number() over (order by x.live desc, x.total desc nulls last, x.votes desc, x.r, x.app_id)::int from (
    select y.app_id, y.name, y.slug, y.url, y.votes, y.creativity, y.idea, y.useful, y.made, y.live,
      round(y.w * y.votes / nullif(max(y.votes) filter (where y.live) over (), 0) + (100 - y.w) * (y.creativity + y.idea + y.useful + y.made) / 40.0, 1) total, y.reached_at r
    from (select l.*, a.name, a.slug, a.url, private.is_live(a) live, (select vote_weight from public.settings)::numeric w
      from public.shortlist l join public.apps a on a.id = l.app_id where l.month = p_month) y) x
$$;

------------------------------------------------------------------ ads (beta: nothing shows, and only admins can open the form, until settings.ads_on is true)
create table public.ads (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  spot text not null check (spot in ('list', 'app')), business text not null check (char_length(business) between 2 and 40),
  line text not null check (char_length(line) between 5 and 80), url text not null check (private.valid_url(url)), logo text not null,
  start_on date not null, weeks int not null check (weeks between 1 and 12),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'stopped')), note text, created_at timestamptz not null default now()
);
create index on public.ads (owner_id); create index on public.ads (spot) where status = 'approved';
alter table public.ads enable row level security; revoke all on public.ads from anon, authenticated;

create function private.ad_running(d public.ads) returns boolean
language sql stable set search_path = '' as $$
  select d.status = 'approved' and clock_timestamp() >= d.start_on::timestamp at time zone 'Indian/Maldives'
    and clock_timestamp() < (d.start_on + d.weeks * 7)::timestamp at time zone 'Indian/Maldives' $$;

-- One ad per spot. When several are running they take turns, an hour each.
create function public.get_ad(p_spot text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('business', d.business, 'line', d.line, 'url', d.url, 'logo', d.logo) from public.ads d
  where (select ads_on from public.settings) and d.spot = p_spot and private.ad_running(d) and not private.is_blocked(d.owner_id)
  order by md5(d.id::text || date_trunc('hour', now())::text) limit 1
$$;

create function public.submit_ad(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  if not private.is_admin() and not (select ads_on from public.settings) then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if private.is_blocked(uid) then return jsonb_build_object('ok', false, 'error', 'blocked'); end if;
  if not private.allow(uid, 'ad', 10, interval '1 day') then return jsonb_build_object('ok', false, 'error', 'slow_down'); end if;
  if not coalesce(private.valid_image(p->>'logo', uid), false) then return jsonb_build_object('ok', false, 'error', 'images'); end if;
  begin
    if (p->>'start_on')::date < (now() at time zone 'Indian/Maldives')::date then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
    insert into public.ads (owner_id, spot, business, line, url, logo, start_on, weeks) values (uid, p->>'spot', private.clean_text(p->>'business'),
      private.clean_text(p->>'line'), btrim(p->>'url'), p->>'logo', (p->>'start_on')::date, (p->>'weeks')::int);
  exception when check_violation or not_null_violation or data_exception then return jsonb_build_object('ok', false, 'error', 'invalid'); end;
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_ad(p_id uuid, p_action text, p_start date default null, p_weeks int default null, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s text := case p_action when 'approve' then 'approved' when 'reject' then 'rejected' when 'stop' then 'stopped' end; b text;
begin
  perform private.require_admin();
  if s is null then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  begin
    update public.ads set status = s, start_on = coalesce(p_start, start_on), weeks = coalesce(p_weeks, weeks), note = private.clean_text(p_note)
      where id = p_id and case when s = 'rejected' then status = 'pending' when s = 'stopped' then status = 'approved' else true end returning business into b;
  exception when check_violation then return jsonb_build_object('ok', false, 'error', 'invalid'); end;
  if b is null then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  perform private.log('ad-' || p_action, b, jsonb_build_object('ad', p_id));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.image_access(p_path text) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.apps a where (a.logo = p_path or p_path = any(a.screenshots)) and private.is_live(a)) then 'public'
    when (select ads_on from public.settings) and exists (select 1 from public.ads d where d.logo = p_path and private.ad_running(d)) then 'public'
    when auth.uid() is not null and (split_part(p_path, '/', 1) = auth.uid()::text or private.is_admin()) then 'private' end
$$;

------------------------------------------------------------------ public reading
create or replace function private.badge_list(aid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'label', label) order by o), '[]') from (
    select 'top-10' kind, '#' || r.rank label, 1 o from private.ranked() r where r.app_id = aid and r.rank <= 10 and r.votes > 0
    union all select 'month-winner', to_char(m.month, 'FMMonth YYYY'), 0 from public.months m where m.winner_id = aid
    union all select b.kind, a.island, 2 from public.badges b join public.apps a on a.id = b.app_id where b.app_id = aid) x
$$;

create or replace function private.card(a public.apps) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'slug', a.slug, 'name', a.name, 'tagline', a.tagline, 'logo', a.logo,
    'category', a.category, 'builder', a.builder_name, 'island', a.island, 'votes', a.vote_count, 'live_since', a.approved_at,
    'handle', (select handle from public.profiles p where p.user_id = a.owner_id))
$$;

create or replace function public.site_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('submissions_open', s.submissions_open, 'prize_open', private.this_month() <= s.first_month,
    'winner', (select jsonb_build_object('month', m.month, 'name', a.name, 'slug', a.slug, 'builder', a.builder_name)
      from public.months m join public.apps a on a.id = m.winner_id where private.is_live(a) order by m.month desc limit 1),
    'ads_on', s.ads_on, 'live_apps', (select count(*) from public.apps a where private.is_live(a)))
  from public.settings s
$$;

create or replace function public.get_home() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('state', public.site_state(), 'apps', public.get_ranking(null), 'ad', public.get_ad('list'))
$$;

create or replace function public.get_ranking(p_category text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(c order by r), '[]') from (
    select private.card(a) || jsonb_build_object('rank', row_number() over (order by x.rank)) c, x.rank r
    from private.ranked() x join public.apps a on a.id = x.app_id
    where p_category is null or a.category = p_category order by x.rank limit 200) y
$$;

create or replace function public.get_app(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.card(a) || jsonb_build_object('url', a.url, 'story', a.story, 'screenshots', a.screenshots, 'socials', a.socials,
    'badges', private.badge_list(a.id), 'rank', (select r.rank from private.ranked() r where r.app_id = a.id))
  from public.apps a where a.slug = p_slug and private.is_live(a)
$$;

create or replace function public.get_builder(p_handle text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('handle', p.handle, 'name', p.display_name, 'island', p.island, 'socials', p.socials,
    'apps', (select jsonb_agg(private.card(a) || jsonb_build_object('badges', private.badge_list(a.id)) order by a.approved_at desc)
             from public.apps a where a.owner_id = p.user_id and private.is_live(a)))
  from public.profiles p where p.handle = p_handle
    and exists (select 1 from public.apps a where a.owner_id = p.user_id and private.is_live(a))
$$;

create or replace function public.get_badge(p_slug text, p_kind text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', a.name, 'logo', a.logo, 'held', b.x is not null, 'label', b.x->>'label')
  from public.apps a left join lateral (select x from jsonb_array_elements(private.badge_list(a.id)) x where x->>'kind' = p_kind) b on true
  where a.slug = p_slug and private.is_live(a)
$$;

create or replace function public.my_account() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'talent', exists (select 1 from public.talent_optins where user_id = auth.uid()),
    'handle', (select handle from public.profiles where user_id = auth.uid()),
    'votes', (select count(*) from public.votes where user_id = auth.uid()),
    'apps', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'slug', a.slug, 'name', a.name, 'url', a.url, 'tagline', a.tagline,
        'story', a.story, 'category', a.category, 'logo', a.logo, 'screenshots', a.screenshots, 'builder_name', a.builder_name,
        'socials', a.socials, 'island', a.island, 'status', a.status, 'reject_reason', a.reject_reason,
        'live', private.is_live(a), 'votes', a.vote_count, 'badges', private.badge_list(a.id)) order by a.created_at desc)
      from public.apps a where a.owner_id = auth.uid()), '[]')) end
$$;

------------------------------------------------------------------ admin
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object('state', public.site_state(),
    'apps', coalesce((select jsonb_agg(to_jsonb(a) || jsonb_build_object('email', u.email, 'owner_blocked', private.is_blocked(a.owner_id),
        'live', private.is_live(a), 'talent', exists (select 1 from public.talent_optins t where t.user_id = a.owner_id)) order by a.created_at desc)
      from public.apps a join auth.users u on u.id = a.owner_id), '[]'),
    'reports', coalesce((select jsonb_agg(to_jsonb(r) - 'reporter_id' || jsonb_build_object('app', a.name, 'slug', a.slug) order by r.created_at desc)
      from public.reports r join public.apps a on a.id = r.app_id where r.resolved_at is null), '[]'),
    'flags', coalesce((select jsonb_agg(to_jsonb(f) || jsonb_build_object('app', a.name, 'slug', a.slug) order by f.created_at desc)
      from public.flags f join public.apps a on a.id = f.app_id where f.resolved_at is null), '[]'),
    'blocked', coalesce((select jsonb_agg(jsonb_build_object('user_id', b.user_id, 'email', u.email, 'reason', b.reason)) from public.blocked_users b join auth.users u on u.id = b.user_id), '[]'),
    'months', coalesce((select jsonb_agg(jsonb_build_object('month', m.month, 'announced_at', m.announced_at, 'winner', m.winner_name,
        'apps', coalesce((select jsonb_agg(to_jsonb(b) order by b.rank) from private.month_board(m.month) b), '[]')) order by m.month desc)
      from public.months m), '[]'),
    'ads', coalesce((select jsonb_agg(to_jsonb(d) - 'owner_id' || jsonb_build_object('email', u.email, 'running', private.ad_running(d)) order by d.created_at desc)
      from public.ads d join auth.users u on u.id = d.owner_id), '[]'),
    'counts', jsonb_build_object('users', (select count(*) from auth.users), 'votes', (select count(*) from public.votes),
      'votes_today', (select count(*) from public.votes where created_at > now() - interval '24 hours'),
      'errors_today', (select count(*) from public.error_log where at > now() - interval '24 hours')));
end $$;

create function public.admin_review(p_id uuid, p_action text, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.apps; base text; sl text; i int := 1;
begin
  perform private.require_admin();
  perform pg_advisory_xact_lock(4802); -- two approvals at once can't pick the same address
  select * into a from public.apps where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if p_action = 'approve' then
    if private.is_blocked(a.owner_id) then return jsonb_build_object('ok', false, 'error', 'owner_blocked'); end if;
    if a.slug is null then
      base := coalesce(nullif(private.slugify(a.name), ''), 'app'); sl := base;
      while exists (select 1 from public.apps where slug = sl) loop i := i + 1; sl := base || '-' || i; end loop;
    else sl := a.slug; end if;
    update public.apps set status = 'approved', slug = sl, reject_reason = null, updated_at = now(),
      approved_at = coalesce(approved_at, clock_timestamp()) where id = p_id returning * into a;
    perform private.sync_public(p_id);
  elsif p_action = 'reject' and a.status = 'pending' then
    update public.apps set status = 'rejected', reject_reason = private.clean_text(p_reason), updated_at = now() where id = p_id;
  elsif p_action = 'hide' and a.status = 'approved' then
    update public.apps set status = 'hidden', updated_at = now() where id = p_id;
  else return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  perform private.log(p_action, a.name, jsonb_build_object('app', p_id, 'reason', p_reason));
  return jsonb_build_object('ok', true, 'slug', a.slug);
end $$;

create or replace function public.admin_edit_app(p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.apps;
begin
  perform private.require_admin();
  select * into a from public.apps where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  begin
    update public.apps set name = private.clean_text(p->>'name'), url = btrim(p->>'url'), tagline = private.clean_text(p->>'tagline'),
      story = private.clean_text(p->>'story', true), category = p->>'category', builder_name = private.clean_text(p->>'builder_name'),
      island = private.clean_text(p->>'island'), updated_at = now() where id = p_id;
  exception when check_violation or not_null_violation then return jsonb_build_object('ok', false, 'error', 'invalid'); end;
  if a.status = 'approved' then perform private.sync_public(p_id); end if;
  perform private.log('edit', a.name, jsonb_build_object('app', p_id));
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_settings(p_open boolean default null, p_ads boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.settings set submissions_open = coalesce(p_open, submissions_open), ads_on = coalesce(p_ads, ads_on) where id;
  perform private.log('settings', null, jsonb_build_object('open', p_open, 'ads', p_ads));
  return jsonb_build_object('ok', true);
end $$;

-- p_action: score (one app), recount (after removing fake votes) or announce (final, shows on the site).
create function public.admin_month(p_month date, p_action text, p_app uuid default null, p_scores jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare w record; nm text;
begin
  perform private.require_admin();
  perform pg_advisory_xact_lock(4801);
  perform 1 from public.months where month = p_month and announced_at is null for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if p_action = 'score' then
    begin
      update public.shortlist set creativity = (p_scores->>'creativity')::smallint, idea = (p_scores->>'idea')::smallint,
        useful = (p_scores->>'useful')::smallint, made = (p_scores->>'made')::smallint where month = p_month and app_id = p_app;
    exception when check_violation or invalid_text_representation or numeric_value_out_of_range then return jsonb_build_object('ok', false, 'error', 'score'); end;
    if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  elsif p_action = 'recount' then perform private.fill_shortlist(p_month);
  elsif p_action = 'announce' then
    if exists (select 1 from private.month_board(p_month) b where b.live and b.total is null) then return jsonb_build_object('ok', false, 'error', 'unscored'); end if;
    select * into w from private.month_board(p_month) b where b.live and b.rank = 1;
    if not found then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
    if w.app_id is distinct from p_app then return jsonb_build_object('ok', false, 'error', 'changed'); end if;
    update public.months set announced_at = now(), winner_id = w.app_id, winner_name = w.name where month = p_month;
    nm := w.name;
  else return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  perform private.log('month-' || p_action, coalesce(nm, p_month::text), jsonb_build_object('month', p_month, 'app', p_app, 'scores', p_scores));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_export(p_what text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform private.require_admin();
  if p_what = 'apps' then select jsonb_agg(to_jsonb(a) || jsonb_build_object('email', u.email)) into r from public.apps a join auth.users u on u.id = a.owner_id;
  elsif p_what = 'votes' then select jsonb_agg(jsonb_build_object('app', a.name, 'voter', v.user_id, 'at', v.created_at, 'account_created_at', v.account_created_at)) into r from public.votes v join public.apps a on a.id = v.app_id;
  elsif p_what = 'talent' then select jsonb_agg(jsonb_build_object('builder', p.display_name, 'handle', p.handle, 'email', u.email, 'since', t.created_at)) into r
    from public.talent_optins t join auth.users u on u.id = t.user_id left join public.profiles p on p.user_id = t.user_id;
  else raise exception 'not_allowed'; end if;
  perform private.log('export', p_what);
  return coalesce(r, '[]');
end $$;

create or replace function public.health() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('db', true, 'errors_last_hour', (select count(*) from public.error_log where at > now() - interval '1 hour'),
    'month_overdue', (select clock_timestamp() > private.month_end(l.m) + interval '15 minutes' and l.m >= s.first_month
        and not exists (select 1 from public.months x where x.month = l.m)
      from public.settings s, (select (private.this_month() - interval '1 month')::date m) l)) $$;

------------------------------------------------------------------ who may call what
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.admin_review(uuid, text, text), public.admin_settings(boolean, boolean), public.admin_month(date, text, uuid, jsonb),
  public.submit_ad(jsonb), public.admin_ad(uuid, text, date, int, text) from public, anon;
grant execute on function public.admin_review(uuid, text, text), public.admin_settings(boolean, boolean), public.admin_month(date, text, uuid, jsonb),
  public.submit_ad(jsonb), public.admin_ad(uuid, text, date, int, text) to authenticated;
grant execute on function public.get_ad(text) to anon, authenticated;
-- Kon App Eh comes back later. Its form stays shut until then.
revoke execute on function public.nominate(text, text, text, boolean) from public, anon, authenticated;
