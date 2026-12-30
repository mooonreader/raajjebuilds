-- "Spotted" apps: found by the team and listed with credit. The builder can claim one, or anyone can ask us to take it down.
alter table public.apps add column spotted boolean not null default false, add column claimed_at timestamptz,
  add column source_url text check (source_url is null or private.valid_url(source_url)),
  alter column permission_confirmed_at drop not null, drop constraint apps_screenshots_check,
  add constraint apps_screenshots_check check (cardinality(screenshots) between (case when spotted then 0 else 1 end) and 5),
  add constraint permission_or_spotted check (permission_confirmed_at is not null or (spotted and claimed_at is null));
alter table public.reports drop constraint reports_reason_check,
  add constraint reports_reason_check check (reason in ('scam','not-theirs','broken','offensive','privacy','other','remove'));

create table public.claims (
  id bigint generated always as identity primary key,
  app_id uuid not null references public.apps(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade,
  proof text not null check (char_length(proof) between 10 and 1000), created_at timestamptz not null default now(), unique (app_id, user_id)
);
create index on public.claims (user_id);
alter table public.claims enable row level security; revoke all on public.claims from anon, authenticated;

create function private.unclaimed(a public.apps) returns boolean
language sql immutable set search_path = '' as $$ select a.spotted and a.claimed_at is null $$;

create or replace function private.card(a public.apps) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'slug', a.slug, 'name', a.name, 'tagline', a.tagline, 'logo', a.logo,
    'category', a.category, 'builder', a.builder_name, 'island', a.island, 'votes', a.vote_count, 'live_since', a.approved_at, 'spotted', private.unclaimed(a),
    'handle', case when not private.unclaimed(a) then (select handle from public.profiles p where p.user_id = a.owner_id) end)
$$;

create or replace function public.get_app(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.card(a) || jsonb_build_object('url', a.url, 'story', a.story, 'screenshots', a.screenshots, 'socials', a.socials,
    'source', case when private.unclaimed(a) then a.source_url end,
    'badges', private.badge_list(a.id), 'rank', (select r.rank from private.ranked() r where r.app_id = a.id))
  from public.apps a where a.slug = p_slug and private.is_live(a)
$$;

create or replace function public.get_builder(p_handle text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('handle', p.handle, 'name', p.display_name, 'island', p.island, 'socials', p.socials,
    'apps', (select jsonb_agg(private.card(a) || jsonb_build_object('badges', private.badge_list(a.id)) order by a.approved_at desc)
             from public.apps a where a.owner_id = p.user_id and private.is_live(a) and not private.unclaimed(a)))
  from public.profiles p where p.handle = p_handle
    and exists (select 1 from public.apps a where a.owner_id = p.user_id and private.is_live(a) and not private.unclaimed(a))
$$;

-- An unclaimed app has no builder here, so it gets no builder page and no island badge.
create or replace function private.sync_public(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.apps; h text;
begin
  select * into a from public.apps where id = p_id;
  if private.unclaimed(a) then return; end if;
  h := coalesce(nullif(private.slugify(a.builder_name), ''), 'builder');
  if char_length(h) < 2 then h := 'builder'; end if;
  if exists (select 1 from public.profiles where handle = h and user_id <> a.owner_id) then h := h || '-' || substr(md5(a.owner_id::text), 1, 4); end if;
  insert into public.profiles (user_id, handle, display_name, island, socials) values (a.owner_id, h, a.builder_name, a.island, a.socials)
    on conflict (user_id) do update set display_name = excluded.display_name, island = excluded.island, socials = excluded.socials;
  if a.island is null then delete from public.badges where app_id = p_id and kind = 'island';
  else insert into public.badges (app_id, kind) values (p_id, 'island') on conflict do nothing; end if;
end $$;

-- Only apps with a builder behind them can win.
create or replace function private.fill_shortlist(m date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  create temp table picks on commit drop as
    select a.id, count(*)::int votes, max(v.created_at) reached_at
    from public.apps a join public.votes v on v.app_id = a.id and v.created_at >= private.month_start(m) and v.created_at < private.month_end(m)
    where private.is_live(a) and not private.unclaimed(a) and a.approved_at < private.month_end(m) and not exists (select 1 from public.months w where w.winner_id = a.id)
    group by a.id order by 2 desc, 3, a.id limit 10;
  delete from public.shortlist s where s.month = m and s.app_id not in (select id from picks);
  insert into public.shortlist (month, app_id, votes, reached_at) select m, id, votes, reached_at from picks
    on conflict (month, app_id) do update set votes = excluded.votes, reached_at = excluded.reached_at;
  drop table picks;
end $$;

create or replace function public.allow_upload() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  return auth.uid() is not null and not private.is_blocked(auth.uid())
    and (private.is_admin() or private.allow(auth.uid(), 'upload', 40, interval '1 day'));
end $$;

create function private.bare_url(u text) returns text
language sql immutable set search_path = '' as $$ select rtrim(regexp_replace(lower(u), '^https?://(www\.)?', ''), '/') $$;

-- Adds a found app to the "To check" list. It still needs approving like any other.
create function public.admin_spot(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); shots text[]; rid uuid;
begin
  perform private.require_admin();
  if exists (select 1 from public.apps a where private.bare_url(a.url) = private.bare_url(btrim(p->>'url'))) then return jsonb_build_object('ok', false, 'error', 'duplicate'); end if;
  begin
    select coalesce(array_agg(x), '{}') into shots from jsonb_array_elements_text(coalesce(p->'screenshots', '[]')) x;
    if not coalesce(private.valid_image(p->>'logo', uid), false) or exists (select 1 from unnest(shots) s where not private.valid_image(s, uid)) then
      return jsonb_build_object('ok', false, 'error', 'images'); end if;
    insert into public.apps (owner_id, spotted, source_url, name, url, tagline, story, category, logo, screenshots, builder_name, socials, island)
    values (uid, true, btrim(p->>'source'), private.clean_text(p->>'name'), btrim(p->>'url'), private.clean_text(p->>'tagline'), private.clean_text(p->>'story', true), p->>'category',
      p->>'logo', shots, private.clean_text(p->>'builder_name'), private.clean_socials(coalesce(p->'socials', '{}')), private.clean_text(p->>'island')) returning id into rid;
  exception when check_violation or not_null_violation or raise_exception or invalid_parameter_value then return jsonb_build_object('ok', false, 'error', 'invalid'); end;
  perform private.log('spot', p->>'name', jsonb_build_object('app', rid));
  return jsonb_build_object('ok', true, 'id', rid);
end $$;

create function public.claim_app(p_app uuid, p_proof text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  if private.is_blocked(uid) then return jsonb_build_object('ok', false, 'error', 'blocked'); end if;
  if not private.allow(uid, 'claim', 5, interval '1 day') then return jsonb_build_object('ok', false, 'error', 'slow_down'); end if;
  if not exists (select 1 from public.apps a where a.id = p_app and private.is_live(a) and private.unclaimed(a)) then return jsonb_build_object('ok', false, 'error', 'claimed'); end if;
  begin
    insert into public.claims (app_id, user_id, proof) values (p_app, uid, private.clean_text(p_proof, true))
      on conflict (app_id, user_id) do update set proof = excluded.proof, created_at = now();
  exception when check_violation or not_null_violation then return jsonb_build_object('ok', false, 'error', 'invalid'); end;
  return jsonb_build_object('ok', true);
end $$;

create function public.admin_claims() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'app', a.name, 'slug', a.slug, 'url', a.url, 'source', a.source_url, 'email', u.email, 'proof', c.proof, 'created_at', c.created_at) order by c.created_at)
    from public.claims c join public.apps a on a.id = c.app_id join auth.users u on u.id = c.user_id), '[]');
end $$;

-- Yes hands the app over: the claimer becomes its owner, and any vote they gave it goes.
create function public.admin_claim(p_id bigint, p_yes boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.claims; a public.apps;
begin
  perform private.require_admin();
  select * into c from public.claims where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into a from public.apps where id = c.app_id for update;
  if p_yes then
    if not private.unclaimed(a) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
    if private.is_blocked(c.user_id) then return jsonb_build_object('ok', false, 'error', 'owner_blocked'); end if;
    delete from public.votes where app_id = a.id and user_id = c.user_id;
    update public.apps set owner_id = c.user_id, claimed_at = now(), permission_confirmed_at = c.created_at, updated_at = now() where id = a.id;
    perform private.rebuild_milestones(a.id);
    perform private.sync_public(a.id);
    delete from public.claims where app_id = a.id;
  else delete from public.claims where id = p_id; end if;
  perform private.log(case when p_yes then 'claim-yes' else 'claim-no' end, a.name, jsonb_build_object('app', a.id, 'user', c.user_id));
  return jsonb_build_object('ok', true);
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.admin_spot(jsonb), public.claim_app(uuid, text), public.admin_claims(), public.admin_claim(bigint, boolean) from public, anon;
grant execute on function public.admin_spot(jsonb), public.claim_app(uuid, text), public.admin_claims(), public.admin_claim(bigint, boolean) to authenticated;
