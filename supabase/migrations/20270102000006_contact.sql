-- Everyone who sends an app leaves a contact number and how they like to be reached. Only they and the admins can see it.
-- Takes out the "open to job or internship offers" choice.

do $$ begin
  if exists (select 1 from public.talent_optins) then raise exception 'someone is open to offers, tell them first'; end if;
end $$;

-- Empty on apps sent before this, and on apps the team spotted.
alter table public.apps add column phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  add column contact_by text[] check (cardinality(contact_by) > 0 and contact_by <@ array['viber','whatsapp','telegram','call','sms']);

-- One shape for every number: +9607771234. Seven digits on their own are Maldivian. Null if it can't be a phone number.
create function private.clean_phone(t text) returns text
language sql immutable set search_path = '' as $$
  select case when y ~ '^[3679][0-9]{6}$' then '+960' || y
    when y ~ '^960[3679][0-9]{6}$' then '+' || y
    when y ~ '^\+960' and y !~ '^\+960[3679][0-9]{6}$' then null
    when y ~ '^\+[1-9][0-9]{7,14}$' then y end
  from (select regexp_replace(regexp_replace(replace(private.clean_text(t), '(0)', ''), '[ ().-]', '', 'g'), '^00', '+') y) x
$$;

-- Each choice once, in a fixed order. Null if there are none or one isn't on the list.
create function private.clean_contact_by(j jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(j) = 'array' and j <@ '["viber","whatsapp","telegram","call","sms"]' then
    (select array_agg(k order by o) from unnest(array['viber','whatsapp','telegram','call','sms']) with ordinality u(k, o) where j ? k) end
$$;
revoke execute on function private.clean_phone(text), private.clean_contact_by(jsonb) from public, anon, authenticated;

create or replace function public.submit_app(p jsonb, p_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); shots text[]; rid uuid; a public.apps;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  if private.is_blocked(uid) then return jsonb_build_object('ok', false, 'error', 'blocked'); end if;
  if not private.allow(uid, 'submit', 15, interval '1 day') then return jsonb_build_object('ok', false, 'error', 'slow_down'); end if;
  if (p->>'permission') is distinct from 'true' then return jsonb_build_object('ok', false, 'error', 'permission'); end if;
  if p_id is null and not (select submissions_open from public.settings) then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  a.phone := private.clean_phone(p->>'phone');
  if a.phone is null then return jsonb_build_object('ok', false, 'error', 'phone'); end if;
  a.contact_by := private.clean_contact_by(p->'contact_by');
  if a.contact_by is null then return jsonb_build_object('ok', false, 'error', 'contact_by'); end if;
  begin
    select coalesce(array_agg(x), '{}') into shots from jsonb_array_elements_text(p->'screenshots') x;
    if not coalesce(private.valid_image(p->>'logo', uid), false) or exists (select 1 from unnest(shots) s where not private.valid_image(s, uid)) then
      return jsonb_build_object('ok', false, 'error', 'images'); end if;
    a.name := private.clean_text(p->>'name'); a.url := btrim(p->>'url'); a.tagline := private.clean_text(p->>'tagline');
    a.story := private.clean_text(p->>'story', true); a.category := p->>'category'; a.builder_name := private.clean_text(p->>'builder_name');
    a.socials := private.clean_socials(coalesce(p->'socials', '{}')); a.island := private.clean_text(p->>'island');
    if p_id is null then
      insert into public.apps (owner_id, name, url, tagline, story, category, logo, screenshots, builder_name, socials, island, phone, contact_by, permission_confirmed_at)
      values (uid, a.name, a.url, a.tagline, a.story, a.category, p->>'logo', shots, a.builder_name, a.socials, a.island, a.phone, a.contact_by, now()) returning id into rid;
    else
      update public.apps set name = a.name, url = a.url, tagline = a.tagline, story = a.story, category = a.category, logo = p->>'logo',
        screenshots = shots, builder_name = a.builder_name, socials = a.socials, island = a.island, phone = a.phone, contact_by = a.contact_by, permission_confirmed_at = now(),
        status = 'pending', reject_reason = null, updated_at = now()
      where id = p_id and owner_id = uid and status in ('pending','rejected') returning id into rid;
      if rid is null then return jsonb_build_object('ok', false, 'error', 'not_editable'); end if;
    end if;
  exception when check_violation or not_null_violation or raise_exception or invalid_parameter_value then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end;
  return jsonb_build_object('ok', true, 'id', rid);
end $$;

create or replace function public.my_account() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'handle', (select handle from public.profiles where user_id = auth.uid()),
    'votes', (select count(*) from public.votes where user_id = auth.uid()),
    'apps', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'slug', a.slug, 'name', a.name, 'url', a.url, 'tagline', a.tagline,
        'story', a.story, 'category', a.category, 'logo', a.logo, 'screenshots', a.screenshots, 'builder_name', a.builder_name,
        'socials', a.socials, 'island', a.island, 'phone', a.phone, 'contact_by', a.contact_by, 'status', a.status, 'reject_reason', a.reject_reason,
        'live', private.is_live(a), 'votes', a.vote_count, 'badges', private.badge_list(a.id)) order by a.created_at desc)
      from public.apps a where a.owner_id = auth.uid()), '[]')) end
$$;

create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object('state', public.site_state(),
    'apps', coalesce((select jsonb_agg(to_jsonb(a) || jsonb_build_object('email', u.email, 'owner_blocked', private.is_blocked(a.owner_id),
        'live', private.is_live(a)) order by a.created_at desc)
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

create or replace function public.admin_export(p_what text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform private.require_admin();
  if p_what = 'apps' then select jsonb_agg(to_jsonb(a) || jsonb_build_object('email', u.email)) into r from public.apps a join auth.users u on u.id = a.owner_id;
  elsif p_what = 'votes' then select jsonb_agg(jsonb_build_object('app', a.name, 'voter', v.user_id, 'at', v.created_at, 'account_created_at', v.account_created_at)) into r from public.votes v join public.apps a on a.id = v.app_id;
  else raise exception 'not_allowed'; end if;
  perform private.log('export', p_what);
  return coalesce(r, '[]');
end $$;

drop function public.set_talent(boolean, boolean);
drop table public.talent_optins;
