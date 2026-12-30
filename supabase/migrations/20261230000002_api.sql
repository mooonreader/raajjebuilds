-- Everything the website can ask the database for.

------------------------------------------------------------------ public reading
create function private.top10() returns table (app_id uuid, rank int)
language sql stable security definer set search_path = '' as $$
  select id, r from (
    select a.id, row_number() over (order by a.vote_count desc, m.reached_at nulls last, a.approved_at, a.id)::int r
    from public.apps a left join public.milestones m on m.app_id = a.id and m.scope = 'all' and m.count = a.vote_count
    where private.is_live(a) and a.vote_count > 0) x where r <= 10
$$;

create function private.badge_list(aid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'week', week_start, 'label', label) order by o), '[]') from (
    select b.kind, b.week_start, case b.kind when 'first-50' then '#' || a.first50_no when 'island' then a.island end label,
      case when b.kind like 'weekly%' then 1 when b.kind = 'first-50' then 3 else 4 end o
    from public.badges b join public.apps a on a.id = b.app_id where b.app_id = aid
    union all select 'top-10', null, '#' || t.rank, 2 from private.top10() t where t.app_id = aid) x
$$;

create function private.card(a public.apps) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'slug', a.slug, 'name', a.name, 'tagline', a.tagline, 'logo', a.logo,
    'category', a.category, 'builder', a.builder_name, 'island', a.island, 'votes', a.vote_count, 'launch_week', a.launch_week,
    'handle', (select handle from public.profiles p where p.user_id = a.owner_id))
$$;

create function public.site_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('first_week', s.first_week, 'new_year', s.new_year, 'submissions_open', s.submissions_open,
    'first50', s.next_first50 - 1, 'voting', w >= s.first_week, 'week', greatest(w, s.first_week),
    'starts_at', private.week_start_ts(greatest(w, s.first_week)), 'ends_at', private.week_end_ts(greatest(w, s.first_week)))
  from public.settings s, private.week_of(clock_timestamp()) w
$$;

create function public.get_home() returns jsonb
language sql stable security definer set search_path = '' as $$
  with st as (select public.site_state() s), wk as (select (s->>'week')::date w, (s->>'voting')::boolean v from st)
  select jsonb_build_object('state', (select s from st),
    'apps', case when (select v from wk) then coalesce((
      select jsonb_agg(private.card(a) || jsonb_build_object('rank', x.rank, 'week_votes', x.votes) order by x.rank)
      from private.week_standing((select w from wk)) x join public.apps a on a.id = x.app_id), '[]') else '[]' end,
    'winners', coalesce((
      select jsonb_agg(private.card(a) || jsonb_build_object('rank', r.rank, 'week_votes', r.votes) order by r.rank)
      from public.weekly_results r join public.apps a on a.id = r.app_id
      where r.week_start = (select w from wk) - 7 and r.rank <= 3 and r.votes > 0 and a.status = 'approved'), '[]'))
$$;

create function public.get_ranking(p_category text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(c order by r), '[]') from (
    select private.card(a) || jsonb_build_object('rank', row_number() over w) c, row_number() over w r
    from public.apps a left join public.milestones m on m.app_id = a.id and m.scope = 'all' and m.count = a.vote_count
    where private.is_live(a) and (p_category is null or a.category = p_category)
    window w as (order by a.vote_count desc, m.reached_at nulls last, a.approved_at, a.id)
    order by r limit 200) x
$$;

create function public.get_app(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.card(a) || jsonb_build_object('url', a.url, 'story', a.story, 'screenshots', a.screenshots, 'socials', a.socials,
    'badges', private.badge_list(a.id), 'week_votes', a.week_votes,
    'week_open', clock_timestamp() < private.week_end_ts(a.launch_week), 'week_ends_at', private.week_end_ts(a.launch_week),
    'week_rank', coalesce((select r.rank from public.weekly_results r where r.app_id = a.id),
      (select s.rank from private.week_standing(a.launch_week) s where s.app_id = a.id and clock_timestamp() < private.week_end_ts(a.launch_week))))
  from public.apps a where a.slug = p_slug and private.is_live(a)
$$;

create function public.get_builder(p_handle text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('handle', p.handle, 'name', p.display_name, 'island', p.island, 'socials', p.socials,
    'apps', (select jsonb_agg(private.card(a) || jsonb_build_object('badges', private.badge_list(a.id)) order by a.launch_week desc)
             from public.apps a where a.owner_id = p.user_id and private.is_live(a)))
  from public.profiles p where p.handle = p_handle
    and exists (select 1 from public.apps a where a.owner_id = p.user_id and private.is_live(a))
$$;

create function public.get_badge(p_slug text, p_kind text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', a.name, 'logo', a.logo, 'held', b.x is not null, 'label', b.x->>'label', 'week', b.x->>'week')
  from public.apps a left join lateral (select x from jsonb_array_elements(private.badge_list(a.id)) x where x->>'kind' = p_kind) b on true
  where a.slug = p_slug and private.is_live(a)
$$;

-- 'public' for images of live apps, 'private' if only this viewer may see it, null if nobody asking may.
create function public.image_access(p_path text) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.apps a where (a.logo = p_path or p_path = any(a.screenshots)) and private.is_live(a)) then 'public'
    when auth.uid() is not null and (split_part(p_path, '/', 1) = auth.uid()::text or private.is_admin()) then 'private' end
$$;

------------------------------------------------------------------ builders
create function private.clean_socials(j jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare k text; v text; r jsonb := '{}';
begin
  foreach k in array array['website','instagram','facebook','x','linkedin','github','tiktok'] loop
    v := private.clean_text(j->>k);
    if v is not null then
      if not private.valid_url(v) then raise exception 'bad_social'; end if;
      r := r || jsonb_build_object(k, v);
    end if;
  end loop;
  return r;
end $$;

create function private.valid_image(p text, uid uuid) returns boolean
language sql immutable set search_path = '' as $$ select p ~ ('^' || uid || '/[0-9a-f-]{36}\.webp$') $$;

create function public.allow_upload() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  return auth.uid() is not null and not private.is_blocked(auth.uid())
    and private.allow(auth.uid(), 'upload', 40, interval '1 day');
end $$;

create function public.submit_app(p jsonb, p_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); shots text[]; rid uuid; a public.apps;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  if private.is_blocked(uid) then return jsonb_build_object('ok', false, 'error', 'blocked'); end if;
  if not private.allow(uid, 'submit', 15, interval '1 day') then return jsonb_build_object('ok', false, 'error', 'slow_down'); end if;
  if (p->>'permission') is distinct from 'true' then return jsonb_build_object('ok', false, 'error', 'permission'); end if;
  if p_id is null and not (select submissions_open from public.settings) then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  begin
    select coalesce(array_agg(x), '{}') into shots from jsonb_array_elements_text(p->'screenshots') x;
    if not coalesce(private.valid_image(p->>'logo', uid), false) or exists (select 1 from unnest(shots) s where not private.valid_image(s, uid)) then
      return jsonb_build_object('ok', false, 'error', 'images'); end if;
    a.name := private.clean_text(p->>'name'); a.url := btrim(p->>'url'); a.tagline := private.clean_text(p->>'tagline');
    a.story := private.clean_text(p->>'story', true); a.category := p->>'category'; a.builder_name := private.clean_text(p->>'builder_name');
    a.socials := private.clean_socials(coalesce(p->'socials', '{}')); a.island := private.clean_text(p->>'island');
    if p_id is null then
      insert into public.apps (owner_id, name, url, tagline, story, category, logo, screenshots, builder_name, socials, island, permission_confirmed_at)
      values (uid, a.name, a.url, a.tagline, a.story, a.category, p->>'logo', shots, a.builder_name, a.socials, a.island, now()) returning id into rid;
    else
      update public.apps set name = a.name, url = a.url, tagline = a.tagline, story = a.story, category = a.category, logo = p->>'logo',
        screenshots = shots, builder_name = a.builder_name, socials = a.socials, island = a.island, permission_confirmed_at = now(),
        status = 'pending', reject_reason = null, updated_at = now()
      where id = p_id and owner_id = uid and status in ('pending','rejected') returning id into rid;
      if rid is null then return jsonb_build_object('ok', false, 'error', 'not_editable'); end if;
    end if;
  exception when check_violation or not_null_violation or raise_exception or invalid_parameter_value then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end;
  return jsonb_build_object('ok', true, 'id', rid);
end $$;

create function public.my_account() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'talent', exists (select 1 from public.talent_optins where user_id = auth.uid()),
    'handle', (select handle from public.profiles where user_id = auth.uid()),
    'votes', (select count(*) from public.votes where user_id = auth.uid()),
    'apps', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'slug', a.slug, 'name', a.name, 'url', a.url, 'tagline', a.tagline,
        'story', a.story, 'category', a.category, 'logo', a.logo, 'screenshots', a.screenshots, 'builder_name', a.builder_name,
        'socials', a.socials, 'island', a.island, 'status', a.status, 'reject_reason', a.reject_reason, 'launch_week', a.launch_week,
        'live', private.is_live(a), 'votes', a.vote_count, 'badges', private.badge_list(a.id)) order by a.created_at desc)
      from public.apps a where a.owner_id = auth.uid()), '[]')) end
$$;

create function public.set_talent(p_on boolean, p_is_18 boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  if p_on then
    if p_is_18 is not true then return jsonb_build_object('ok', false, 'error', 'age'); end if;
    insert into public.talent_optins (user_id, confirmed_18) values (auth.uid(), true) on conflict do nothing;
  else delete from public.talent_optins where user_id = auth.uid(); end if;
  return jsonb_build_object('ok', true);
end $$;

create function public.delete_my_app(p_id uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare a public.apps;
begin
  delete from public.apps where id = p_id and owner_id = auth.uid() returning * into a;
  if not found then return null; end if;
  return a.screenshots || a.logo;
end $$;

------------------------------------------------------------------ open forms (no login; one shared limit for guests, never per IP)
create function public.report_app(p_app uuid, p_reason text, p_details text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.allow(auth.uid(), 'report', case when auth.uid() is null then 60 else 10 end, interval '1 hour') then
    return jsonb_build_object('ok', false, 'error', 'slow_down'); end if;
  if not exists (select 1 from public.apps a where a.id = p_app and private.is_live(a)) then return jsonb_build_object('ok', false, 'error', 'not_live'); end if;
  begin
    insert into public.reports (app_id, reporter_id, reason, details) values (p_app, auth.uid(), p_reason, private.clean_text(p_details, true));
  exception when check_violation or not_null_violation then return jsonb_build_object('ok', false, 'error', 'invalid'); end;
  return jsonb_build_object('ok', true);
end $$;

create function public.nominate(p_name text, p_link text, p_why text, p_self boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.allow(auth.uid(), 'nominate', case when auth.uid() is null then 60 else 10 end, interval '1 hour') then
    return jsonb_build_object('ok', false, 'error', 'slow_down'); end if;
  begin
    insert into public.nominations (builder_name, link, why, is_self)
    values (private.clean_text(p_name), private.clean_text(p_link), private.clean_text(p_why, true), coalesce(p_self, false));
  exception when check_violation or not_null_violation then return jsonb_build_object('ok', false, 'error', 'invalid'); end;
  return jsonb_build_object('ok', true);
end $$;

------------------------------------------------------------------ admin
create function private.slugify(t text) returns text language sql immutable set search_path = '' as $$
  select btrim(left(regexp_replace(lower(t), '[^a-z0-9]+', '-', 'g'), 40), '-') $$;

create function private.log(act text, tgt text, d jsonb default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), act, tgt, d) $$;

create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object('state', public.site_state(), 'this_week', private.week_of(clock_timestamp()),
    'apps', coalesce((select jsonb_agg(to_jsonb(a) || jsonb_build_object('email', u.email, 'owner_blocked', private.is_blocked(a.owner_id),
        'live', private.is_live(a), 'talent', exists (select 1 from public.talent_optins t where t.user_id = a.owner_id)) order by a.created_at desc)
      from public.apps a join auth.users u on u.id = a.owner_id), '[]'),
    'reports', coalesce((select jsonb_agg(to_jsonb(r) - 'reporter_id' || jsonb_build_object('app', a.name, 'slug', a.slug) order by r.created_at desc)
      from public.reports r join public.apps a on a.id = r.app_id where r.resolved_at is null), '[]'),
    'flags', coalesce((select jsonb_agg(to_jsonb(f) || jsonb_build_object('app', a.name, 'slug', a.slug) order by f.created_at desc)
      from public.flags f join public.apps a on a.id = f.app_id where f.resolved_at is null), '[]'),
    'nominations', coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc) from (select * from public.nominations order by created_at desc limit 200) n), '[]'),
    'blocked', coalesce((select jsonb_agg(jsonb_build_object('user_id', b.user_id, 'email', u.email, 'reason', b.reason)) from public.blocked_users b join auth.users u on u.id = b.user_id), '[]'),
    'closed_weeks', coalesce((select jsonb_agg(week_start order by week_start desc) from public.weeks), '[]'),
    'counts', jsonb_build_object('users', (select count(*) from auth.users), 'votes', (select count(*) from public.votes),
      'votes_today', (select count(*) from public.votes where created_at > now() - interval '24 hours'),
      'errors_today', (select count(*) from public.error_log where at > now() - interval '24 hours')));
end $$;

create function public.admin_review(p_id uuid, p_action text, p_week date default null, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.apps; s public.settings; base text; sl text; i int := 1; fresh boolean;
begin
  perform private.require_admin();
  select * into s from public.settings for update;
  select * into a from public.apps where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if p_action = 'approve' then
    p_week := coalesce(a.launch_week, p_week);
    if p_week is null or extract(isodow from p_week) <> 5 then return jsonb_build_object('ok', false, 'error', 'pick_a_friday'); end if;
    if a.approved_at is null and (p_week < s.first_week or p_week < private.week_of(clock_timestamp())) then
      return jsonb_build_object('ok', false, 'error', 'week_passed'); end if;
    if private.is_blocked(a.owner_id) then return jsonb_build_object('ok', false, 'error', 'owner_blocked'); end if;
    fresh := a.approved_at is null;
    if a.slug is null then
      base := coalesce(nullif(private.slugify(a.name), ''), 'app'); sl := base;
      while exists (select 1 from public.apps where slug = sl) loop i := i + 1; sl := base || '-' || i; end loop;
    else sl := a.slug; end if;
    update public.apps set status = 'approved', slug = sl, launch_week = p_week, reject_reason = null, updated_at = now(),
      approved_at = coalesce(approved_at, clock_timestamp()),
      first50_no = case when fresh and s.next_first50 <= 50 then s.next_first50 else first50_no end where id = p_id returning * into a;
    if fresh and s.next_first50 <= 50 then
      update public.settings set next_first50 = next_first50 + 1 where id;
      insert into public.badges (app_id, kind) values (p_id, 'first-50') on conflict do nothing;
    end if;
    perform private.sync_public(p_id);
  elsif p_action = 'reject' and a.status = 'pending' then
    update public.apps set status = 'rejected', reject_reason = private.clean_text(p_reason), updated_at = now() where id = p_id;
  elsif p_action = 'hide' and a.status = 'approved' then
    update public.apps set status = 'hidden', updated_at = now() where id = p_id;
  else return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  perform private.log(p_action, a.name, jsonb_build_object('app', p_id, 'week', p_week, 'reason', p_reason));
  return jsonb_build_object('ok', true, 'slug', a.slug);
end $$;

-- Public builder profile and island badge are copied only from details an admin has approved.
create function private.sync_public(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.apps; h text;
begin
  select * into a from public.apps where id = p_id;
  h := coalesce(nullif(private.slugify(a.builder_name), ''), 'builder');
  if char_length(h) < 2 then h := 'builder'; end if;
  if exists (select 1 from public.profiles where handle = h and user_id <> a.owner_id) then h := h || '-' || substr(md5(a.owner_id::text), 1, 4); end if;
  insert into public.profiles (user_id, handle, display_name, island, socials) values (a.owner_id, h, a.builder_name, a.island, a.socials)
    on conflict (user_id) do update set display_name = excluded.display_name, island = excluded.island, socials = excluded.socials;
  if a.island is null then delete from public.badges where app_id = p_id and kind = 'island';
  else insert into public.badges (app_id, kind) values (p_id, 'island') on conflict do nothing; end if;
end $$;

create function public.admin_edit_app(p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.apps; w date := nullif(p->>'launch_week', '')::date;
begin
  perform private.require_admin();
  select * into a from public.apps where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if w is not null and w is distinct from a.launch_week then
    if a.vote_count > 0 or exists (select 1 from public.weekly_results where app_id = p_id) then return jsonb_build_object('ok', false, 'error', 'already_has_votes'); end if;
    if w < (select first_week from public.settings) or w < private.week_of(clock_timestamp()) then return jsonb_build_object('ok', false, 'error', 'week_passed'); end if;
  end if;
  begin
    update public.apps set name = private.clean_text(p->>'name'), url = btrim(p->>'url'), tagline = private.clean_text(p->>'tagline'),
      story = private.clean_text(p->>'story', true), category = p->>'category', builder_name = private.clean_text(p->>'builder_name'),
      island = private.clean_text(p->>'island'), launch_week = coalesce(w, launch_week), updated_at = now() where id = p_id;
  exception when check_violation or not_null_violation then return jsonb_build_object('ok', false, 'error', 'invalid'); end;
  if a.status = 'approved' then perform private.sync_public(p_id); end if;
  perform private.log('edit', a.name, jsonb_build_object('app', p_id));
  return jsonb_build_object('ok', true);
end $$;

-- Blocking hides the person's apps and takes away their votes. Locked weekly results never change.
create function public.admin_block(p_user uuid, p_on boolean, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t uuid[]; x uuid;
begin
  perform private.require_admin();
  if p_user = auth.uid() then return jsonb_build_object('ok', false, 'error', 'not_yourself'); end if;
  if p_on then
    insert into public.blocked_users (user_id, reason) values (p_user, private.clean_text(p_reason)) on conflict do nothing;
    update public.apps set status = 'hidden' where owner_id = p_user and status = 'approved';
    update public.apps set status = 'rejected', reject_reason = 'Account blocked' where owner_id = p_user and status = 'pending';
    select array_agg(app_id order by app_id) into t from public.votes where user_id = p_user;
    delete from public.votes where user_id = p_user;
    foreach x in array coalesce(t, '{}') loop perform private.rebuild_milestones(x); end loop;
  else delete from public.blocked_users where user_id = p_user; end if;
  perform private.log(case when p_on then 'block' else 'unblock' end, p_user::text, jsonb_build_object('reason', p_reason));
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_votes(p_app uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', v.user_id, 'email', u.email, 'at', v.created_at, 'account_created_at', v.account_created_at,
      'total_votes', (select count(*) from public.votes o where o.user_id = v.user_id)) order by v.created_at desc)
    from (select * from public.votes where app_id = p_app order by created_at desc limit 500) v join auth.users u on u.id = v.user_id), '[]');
end $$;

create function public.admin_resolve(p_kind text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_kind = 'report' then update public.reports set resolved_at = now() where id = p_id;
  elsif p_kind = 'flag' then update public.flags set resolved_at = now() where id = p_id;
  elsif p_kind = 'nomination' then delete from public.nominations where id = p_id;
  else return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  perform private.log('resolve ' || p_kind, p_id::text);
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_settings(p_first_week date, p_new_year boolean, p_open boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.settings;
begin
  perform private.require_admin();
  select * into s from public.settings for update;
  if p_first_week <> s.first_week then
    if extract(isodow from p_first_week) <> 5 then return jsonb_build_object('ok', false, 'error', 'pick_a_friday'); end if;
    if exists (select 1 from public.votes) or exists (select 1 from public.weeks) then return jsonb_build_object('ok', false, 'error', 'already_started'); end if;
    if p_first_week < private.week_of(clock_timestamp()) then return jsonb_build_object('ok', false, 'error', 'week_passed'); end if;
    update public.apps set launch_week = p_first_week where status = 'approved' and (launch_week = s.first_week or launch_week < p_first_week);
  end if;
  update public.settings set first_week = p_first_week, new_year = p_new_year, submissions_open = p_open where id;
  perform private.log('settings', null, jsonb_build_object('first_week', p_first_week, 'new_year', p_new_year, 'open', p_open));
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_export(p_what text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform private.require_admin();
  if p_what = 'apps' then select jsonb_agg(to_jsonb(a) || jsonb_build_object('email', u.email)) into r from public.apps a join auth.users u on u.id = a.owner_id;
  elsif p_what = 'votes' then select jsonb_agg(jsonb_build_object('app', a.name, 'voter', v.user_id, 'at', v.created_at, 'account_created_at', v.account_created_at)) into r from public.votes v join public.apps a on a.id = v.app_id;
  elsif p_what = 'results' then select jsonb_agg(jsonb_build_object('week', w.week_start, 'rank', w.rank, 'app', a.name, 'votes', w.votes, 'reached_at', w.reached_at) order by w.week_start, w.rank) into r from public.weekly_results w join public.apps a on a.id = w.app_id;
  elsif p_what = 'nominations' then select jsonb_agg(to_jsonb(n)) into r from public.nominations n;
  elsif p_what = 'talent' then select jsonb_agg(jsonb_build_object('builder', p.display_name, 'handle', p.handle, 'email', u.email, 'since', t.created_at)) into r
    from public.talent_optins t join auth.users u on u.id = t.user_id left join public.profiles p on p.user_id = t.user_id;
  else raise exception 'not_allowed'; end if;
  perform private.log('export', p_what);
  return coalesce(r, '[]');
end $$;

------------------------------------------------------------------ server only
create function public.log_error(p_message text, p_path text) returns void
language sql security definer set search_path = '' as $$
  insert into public.error_log (message, path) select left(p_message, 500), left(p_path, 200)
  where (select count(*) from public.error_log where at > now() - interval '1 hour') < 500 $$;

create function public.health() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('db', true, 'errors_last_hour', (select count(*) from public.error_log where at > now() - interval '1 hour'),
    'overdue_weeks', (select count(*) from public.settings s, generate_series(s.first_week, private.week_of(clock_timestamp() - interval '15 minutes') - 7, interval '7 days') d
      where not exists (select 1 from public.weeks where week_start = d::date))) $$;

------------------------------------------------------------------ who may call what
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function public.site_state(), public.get_home(), public.get_ranking(text), public.get_app(text), public.get_builder(text),
  public.get_badge(text, text), public.image_access(text), public.report_app(uuid, text, text), public.nominate(text, text, text, boolean),
  public.cast_vote(uuid), public.remove_vote(uuid), public.me(), public.health() to anon, authenticated, service_role;
grant execute on function public.allow_upload(), public.submit_app(jsonb, uuid), public.my_account(), public.set_talent(boolean, boolean), public.delete_my_app(uuid),
  public.admin_overview(), public.admin_review(uuid, text, date, text), public.admin_edit_app(uuid, jsonb), public.admin_block(uuid, boolean, text),
  public.admin_votes(uuid), public.admin_resolve(text, bigint), public.admin_settings(date, boolean, boolean), public.admin_export(text) to authenticated;
grant execute on function public.log_error(text, text) to service_role;

------------------------------------------------------------------ images: private bucket, only the server reads or writes it
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', false, 1500000, array['image/webp']) on conflict (id) do nothing;
