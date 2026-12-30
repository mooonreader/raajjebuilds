-- Voting never closes and apps go live as soon as they are approved.
-- Takes out weekly rounds, winners and First 50. One prize date is kept: the top app at the end of January 2027.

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
  add column prize_ends_at timestamptz default '2027-02-01 00:00+05';

drop function private.week_start_ts(date), private.week_end_ts(date), private.week_of(timestamptz);

-- First moment each app reached each count. Used to break ties.
create table public.milestones (
  app_id uuid not null references public.apps(id) on delete cascade,
  count int not null, reached_at timestamptz not null, primary key (app_id, count)
);
-- The ranking at the prize deadline, written down once so later votes can't change it.
create table public.prize_result (
  ends_at timestamptz not null, rank int not null, app_id uuid references public.apps(id) on delete set null,
  app_name text not null, votes int not null, reached_at timestamptz, primary key (ends_at, rank)
);
alter table public.milestones enable row level security; revoke all on public.milestones from anon, authenticated;
alter table public.prize_result enable row level security; revoke all on public.prize_result from anon, authenticated;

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

-- Counts only votes cast before the deadline, so it stays right even if this runs a little late.
create function private.save_prize_result() returns void
language plpgsql security definer set search_path = '' as $$
declare e timestamptz := (select prize_ends_at from public.settings);
begin
  if e is null or clock_timestamp() < e then return; end if;
  perform pg_advisory_xact_lock(4801);
  if exists (select 1 from public.prize_result where ends_at = e) then return; end if;
  insert into public.prize_result (ends_at, rank, app_id, app_name, votes, reached_at)
  select e, row_number() over (order by count(v.*) desc, max(v.created_at), a.approved_at, a.id), a.id, a.name, count(v.*), max(v.created_at)
  from public.apps a join public.votes v on v.app_id = a.id and v.created_at < e
  where private.is_live(a) and a.approved_at < e group by a.id
  order by 2 limit 20;
end $$;
select cron.schedule('save-prize-result', '*/5 * * * *', 'select private.save_prize_result()');

------------------------------------------------------------------ public reading
create or replace function private.badge_list(aid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'label', label) order by o), '[]') from (
    select 'top-10' kind, '#' || r.rank label, 1 o from private.ranked() r where r.app_id = aid and r.rank <= 10 and r.votes > 0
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
  select jsonb_build_object('submissions_open', s.submissions_open, 'prize_ends_at', s.prize_ends_at,
    'prize_open', coalesce(clock_timestamp() < s.prize_ends_at, false),
    'live_apps', (select count(*) from public.apps a where private.is_live(a)))
  from public.settings s
$$;

create or replace function public.get_home() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('state', public.site_state(), 'apps', public.get_ranking(null))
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
    'prize', coalesce((select jsonb_agg(jsonb_build_object('rank', p.rank, 'app', p.app_name, 'votes', p.votes, 'reached_at', p.reached_at) order by p.rank)
      from public.prize_result p where p.ends_at = (select prize_ends_at from public.settings)), '[]'),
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

create function public.admin_settings(p_open boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.settings set submissions_open = p_open where id;
  perform private.log('settings', null, jsonb_build_object('open', p_open));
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
    'prize_overdue', (select coalesce(prize_ends_at < clock_timestamp() - interval '15 minutes', false)
        and not exists (select 1 from public.prize_result r where r.ends_at = s.prize_ends_at)
        and exists (select 1 from public.votes v join public.apps a on a.id = v.app_id where private.is_live(a) and a.approved_at < s.prize_ends_at and v.created_at < s.prize_ends_at)
      from public.settings s)) $$;

------------------------------------------------------------------ who may call what
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.admin_review(uuid, text, text), public.admin_settings(boolean) from public, anon;
grant execute on function public.admin_review(uuid, text, text), public.admin_settings(boolean) to authenticated;
-- Kon App Eh comes back later. Its form stays shut until then.
revoke execute on function public.nominate(text, text, text, boolean) from public, anon, authenticated;
