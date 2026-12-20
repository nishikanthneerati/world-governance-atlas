-- AFTER — business logic
-- Every function that crosses a user boundary is SECURITY DEFINER with a pinned search_path
-- and does its own authorization. Clients never read other people's rows directly.

-- ---------------------------------------------------------------------------
-- Identity helpers
-- ---------------------------------------------------------------------------
create or replace function public.is_admin(p_user uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from profiles
    where id = p_user and role in ('admin','moderator') and status = 'active'
  );
$$;

create or replace function public.require_user()
returns uuid
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_status text;
begin
  if v_uid is null then
    raise exception 'Sign in to continue' using errcode = '28000';
  end if;
  select status into v_status from profiles where id = v_uid;
  if v_status is null then
    raise exception 'Account not found' using errcode = '28000';
  end if;
  if v_status in ('suspended','banned') then
    raise exception 'This account is %', v_status using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

-- Liking, messaging and posting need an account in good standing with a finished profile.
create or replace function public.require_active_user()
returns uuid
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
  v_p profiles;
begin
  select * into v_p from profiles where id = v_uid;
  if v_p.status = 'restricted' then
    raise exception 'Your account is restricted while we review a report' using errcode = '42501';
  end if;
  if v_p.onboarding_completed_at is null then
    raise exception 'Finish your profile first' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

create or replace function public.require_admin()
returns uuid
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not is_admin(v_uid) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

create or replace function public.is_blocked_between(p_a uuid, p_b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from blocks
    where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a)
  );
$$;

-- True when either person has listed the other's email or phone under contact blocking.
create or replace function public.is_contact_blocked_between(p_a uuid, p_b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from blocked_contacts bc
    join user_private up on up.user_id = case when bc.user_id = p_a then p_b else p_a end
    where bc.user_id in (p_a, p_b)
      and bc.contact_hash in (up.email_hash, up.phone_hash)
  );
$$;

create or replace function public.active_match_id(p_a uuid, p_b uuid)
returns uuid
language sql stable security definer set search_path = public
as $$
  select id from matches
  where user_a = least(p_a, p_b) and user_b = greatest(p_a, p_b) and status = 'active';
$$;

-- Central visibility rule for one person looking at another person's profile.
create or replace function public.can_view_profile(p_viewer uuid, p_target uuid)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  v_t profiles;
  v_vis text;
begin
  if p_viewer is null or p_target is null then return false; end if;
  if p_viewer = p_target then return true; end if;
  if is_admin(p_viewer) then return true; end if;

  select * into v_t from profiles where id = p_target;
  if v_t.id is null
     or v_t.onboarding_completed_at is null
     or v_t.status in ('suspended','banned') then
    return false;
  end if;
  if is_blocked_between(p_viewer, p_target) then return false; end if;
  if active_match_id(p_viewer, p_target) is not null then return true; end if;
  if is_contact_blocked_between(p_viewer, p_target) then return false; end if;

  select profile_visibility into v_vis from user_settings where user_id = p_target;
  if coalesce(v_vis, 'everyone') = 'everyone' then return true; end if;
  if v_vis = 'liked_only' then
    return exists (select 1 from likes where liker_id = p_target and liked_id = p_viewer);
  end if;
  return false;
end;
$$;

create or replace function public.primary_photo_path(p_user uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select storage_path from profile_photos
  where user_id = p_user and not is_private and moderation_status = 'approved'
  order by is_primary desc, position asc, created_at asc
  limit 1;
$$;

-- Small public card used in lists (matches, likes, conversations, ads, notifications).
create or replace function public.profile_card(p_user uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'id', p.id,
    'display_name', p.display_name,
    'age', age_of(p.birth_date),
    'city', p.city,
    'profession', p.profession,
    'is_verified', p.is_verified,
    'photo_path', primary_photo_path(p.id)
  )
  from profiles p where p.id = p_user;
$$;

create or replace function public.distance_km(lat1 numeric, lng1 numeric, lat2 numeric, lng2 numeric)
returns int
language sql immutable
as $$
  select case
    when lat1 is null or lng1 is null or lat2 is null or lng2 is null then null
    else (
      6371 * 2 * asin(least(1, sqrt(
        power(sin(radians((lat2 - lat1)::float8) / 2), 2) +
        cos(radians(lat1::float8)) * cos(radians(lat2::float8)) *
        power(sin(radians((lng2 - lng1)::float8) / 2), 2)
      )))
    )::int
  end;
$$;

-- Distances are only ever shown as coarse bands.
create or replace function public.distance_band(p_km int)
returns text
language sql immutable
as $$
  select case
    when p_km is null then null
    when p_km < 10 then 'Nearby'
    when p_km < 25 then 'Within 25 km'
    when p_km < 50 then 'Within 50 km'
    when p_km < 100 then 'Within 100 km'
    else 'Over 100 km away'
  end;
$$;

create or replace function public.hash_contact(p_value text)
returns text
language sql immutable
as $$
  select encode(sha256(convert_to(lower(regexp_replace(btrim(p_value), '\s', '', 'g')), 'UTF8')), 'hex');
$$;

-- ---------------------------------------------------------------------------
-- Text screening for public content (Personal Ads)
-- ---------------------------------------------------------------------------
create or replace function public.screen_text(p_text text)
returns text[]
language sql stable security definer set search_path = public
as $$
  with t as (select lower(coalesce(p_text, '')) as s)
  select coalesce(array_agg(distinct f.flag), '{}')
  from t, lateral (
    select mt.category as flag from moderation_terms mt where position(mt.term in t.s) > 0
    union all
    select 'spam' where t.s ~ '(https?://|www\.)'
    union all
    select 'spam' where t.s ~ '(\+?\d[\d\s().-]{8,}\d)'
    union all
    select 'spam' where t.s ~ '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
  ) f;
$$;

-- ---------------------------------------------------------------------------
-- Sign-up plumbing
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_name text := nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 40), '');
  v_confirmed boolean := coalesce((new.raw_user_meta_data ->> 'age_confirmed')::boolean, false);
begin
  insert into profiles (id, display_name, age_confirmed_at)
  values (new.id, v_name, case when v_confirmed then now() end)
  on conflict (id) do nothing;
  insert into user_settings (user_id) values (new.id) on conflict do nothing;
  insert into user_preferences (user_id) values (new.id) on conflict do nothing;
  insert into user_private (user_id, email_hash, phone_hash)
  values (
    new.id,
    case when new.email is not null then hash_contact(new.email) end,
    case when new.phone is not null then hash_contact(new.phone) end
  )
  on conflict (user_id) do update
    set email_hash = excluded.email_hash, phone_hash = excluded.phone_hash;
  return new;
end;
$$;

create or replace function public.handle_user_contact_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update user_private
  set email_hash = case when new.email is not null then hash_contact(new.email) end,
      phone_hash = case when new.phone is not null then hash_contact(new.phone) end
  where user_id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists on_auth_user_contact_changed on auth.users;
create trigger on_auth_user_contact_changed
  after update of email, phone on auth.users
  for each row execute function public.handle_user_contact_change();

-- ---------------------------------------------------------------------------
-- Profile integrity
-- ---------------------------------------------------------------------------
-- Guards the columns a person must never change about themselves, whatever grants exist.
create or replace function public.guard_profile()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_privileged boolean :=
    auth.uid() is null                       -- service role, migrations, SQL editor
    or coalesce(current_setting('after.privileged', true), '') = 'on';  -- our own definer functions
begin
  if new.birth_date is not null and new.birth_date > (current_date - interval '18 years') then
    raise exception 'AFTER is for adults aged 18 and over' using errcode = '23514';
  end if;
  if new.birth_date is not null and new.birth_date < date '1900-01-01' then
    raise exception 'Enter a valid date of birth' using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' and not v_privileged then
    if new.role is distinct from old.role
       or new.status is distinct from old.status
       or new.is_verified is distinct from old.is_verified
       or new.onboarding_completed_at is distinct from old.onboarding_completed_at
       or new.created_at is distinct from old.created_at then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
    if old.onboarding_completed_at is not null and new.birth_date is distinct from old.birth_date then
      raise exception 'Date of birth cannot be changed after sign-up. Contact support if it is wrong.'
        using errcode = '42501';
    end if;
  end if;

  if new.lat is not null then new.lat := round(new.lat, 1); end if;
  if new.lng is not null then new.lng := round(new.lng, 1); end if;
  new.display_name := nullif(btrim(new.display_name), '');
  new.city := nullif(btrim(new.city), '');
  return new;
end;
$$;

create trigger profiles_guard before insert or update on public.profiles
  for each row execute function public.guard_profile();

create or replace function public.guard_profile_photo()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_count int;
begin
  if tg_op = 'INSERT' then
    if split_part(new.storage_path, '/', 1) <> new.user_id::text then
      raise exception 'Photo path must be inside your own folder' using errcode = '42501';
    end if;
    select count(*) into v_count from profile_photos
    where user_id = new.user_id and is_private = new.is_private;
    if v_count >= 6 then
      raise exception 'You can add up to six % photos', case when new.is_private then 'private' else 'profile' end
        using errcode = '23514';
    end if;
    new.moderation_status := 'approved';
  elsif auth.uid() is not null and coalesce(current_setting('after.privileged', true), '') <> 'on' then
    new.moderation_status := old.moderation_status;
    new.storage_path := old.storage_path;
    new.user_id := old.user_id;
  end if;
  if new.is_private then new.is_primary := false; end if;
  return new;
end;
$$;

create trigger profile_photos_guard before insert or update on public.profile_photos
  for each row execute function public.guard_profile_photo();

create or replace function public.set_primary_photo(p_photo uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
begin
  if not exists (
    select 1 from profile_photos
    where id = p_photo and user_id = v_uid and not is_private and moderation_status = 'approved'
  ) then
    raise exception 'Choose one of your public photos' using errcode = '22023';
  end if;
  update profile_photos set is_primary = false where user_id = v_uid and is_primary;
  update profile_photos set is_primary = true where id = p_photo;
end;
$$;

create or replace function public.reorder_photos(p_ids uuid[])
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
begin
  update profile_photos pp
  set position = o.ord::smallint
  from unnest(p_ids) with ordinality as o(id, ord)
  where pp.id = o.id and pp.user_id = v_uid;
end;
$$;

create or replace function public.complete_onboarding()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
  v_p profiles;
begin
  select * into v_p from profiles where id = v_uid;
  if v_p.onboarding_completed_at is not null then return; end if;
  if v_p.age_confirmed_at is null then
    raise exception 'Confirm that you are 18 or over' using errcode = '23514';
  end if;
  if v_p.display_name is null or v_p.birth_date is null or v_p.gender is null or v_p.city is null then
    raise exception 'Add your name, date of birth, gender and city' using errcode = '23514';
  end if;
  if cardinality(v_p.intentions) = 0 then
    raise exception 'Choose at least one thing you are open to' using errcode = '23514';
  end if;
  if primary_photo_path(v_uid) is null then
    raise exception 'Add at least one profile photo' using errcode = '23514';
  end if;
  if not exists (select 1 from profile_photos where user_id = v_uid and is_primary) then
    update profile_photos set is_primary = true
    where id = (
      select id from profile_photos
      where user_id = v_uid and not is_private and moderation_status = 'approved'
      order by position, created_at limit 1
    );
  end if;
  perform set_config('after.privileged', 'on', true);
  update profiles
  set onboarding_completed_at = now(), onboarding_step = 6, last_active_at = now()
  where id = v_uid;
  perform set_config('after.privileged', 'off', true);
  insert into analytics_events (user_id, event) values (v_uid, 'profile_completed');
end;
$$;

create or replace function public.confirm_age()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
begin
  update profiles set age_confirmed_at = coalesce(age_confirmed_at, now()) where id = v_uid;
end;
$$;

create or replace function public.touch_last_active()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prev timestamptz;
begin
  if v_uid is null then return; end if;
  select last_active_at into v_prev from profiles where id = v_uid;
  if v_prev is not null and v_prev > now() - interval '5 minutes' then return; end if;
  update profiles set last_active_at = now() where id = v_uid;
  if v_prev is not null and v_prev < now() - interval '24 hours' then
    insert into analytics_events (user_id, event) values (v_uid, 'user_returned');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------
create or replace function public.notify(
  p_user uuid, p_type text, p_actor uuid, p_entity uuid, p_data jsonb default '{}')
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_s user_settings;
begin
  select * into v_s from user_settings where user_id = p_user;
  if (p_type = 'like' and not coalesce(v_s.notify_likes, true))
     or (p_type = 'match' and not coalesce(v_s.notify_matches, true))
     or (p_type = 'message' and not coalesce(v_s.notify_messages, true))
     or (p_type = 'ad_interest' and not coalesce(v_s.notify_ad_interest, true)) then
    return;
  end if;
  insert into notifications (user_id, type, actor_id, entity_id, data)
  values (p_user, p_type, p_actor, p_entity, coalesce(p_data, '{}'));
end;
$$;

create or replace function public.my_notifications(p_limit int default 30, p_before timestamptz default null)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
begin
  return coalesce((
    select jsonb_agg(row_to_json(x) order by x.created_at desc)
    from (
      select n.id, n.type, n.entity_id, n.data, n.read_at, n.created_at,
             case when n.actor_id is not null and can_view_profile(v_uid, n.actor_id)
                  then profile_card(n.actor_id) end as actor
      from notifications n
      where n.user_id = v_uid and (p_before is null or n.created_at < p_before)
      order by n.created_at desc
      limit least(greatest(p_limit, 1), 100)
    ) x
  ), '[]'::jsonb);
end;
$$;

create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
begin
  update notifications set read_at = now()
  where user_id = v_uid and read_at is null and (p_ids is null or id = any (p_ids));
end;
$$;

-- ---------------------------------------------------------------------------
-- Discovery
-- ---------------------------------------------------------------------------
create or replace function public.profile_detail(p_viewer uuid, p_target uuid, p_include_private boolean)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'id', p.id,
    'display_name', p.display_name,
    'age', age_of(p.birth_date),
    'gender', p.gender,
    'city', p.city,
    'profession', p.profession,
    'education', p.education,
    'bio', p.bio,
    'intentions', p.intentions,
    'is_verified', p.is_verified,
    'active_recently', case
      when coalesce(s.show_last_active, true) then coalesce(p.last_active_at > now() - interval '3 days', false)
      else null end,
    'distance', case
      when p_viewer = p.id or not coalesce(s.show_distance, true) then null
      else distance_band(distance_km(v.lat, v.lng, p.lat, p.lng)) end,
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object('id', ph.id, 'path', ph.storage_path, 'is_private', ph.is_private)
                       order by ph.is_private, ph.is_primary desc, ph.position, ph.created_at)
      from profile_photos ph
      where ph.user_id = p.id and ph.moderation_status = 'approved'
        and (not ph.is_private or p_include_private)
    ), '[]'::jsonb),
    'private_photo_count', (
      select count(*) from profile_photos ph
      where ph.user_id = p.id and ph.is_private and ph.moderation_status = 'approved'),
    'prompts', coalesce((
      select jsonb_agg(jsonb_build_object('id', pp.id, 'prompt', pr.text, 'answer', pp.answer) order by pp.position)
      from profile_prompts pp join prompts pr on pr.id = pp.prompt_id
      where pp.user_id = p.id
    ), '[]'::jsonb),
    'interests', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', i.id, 'name', i.name,
               'shared', exists (select 1 from user_interests mine
                                 where mine.user_id = p_viewer and mine.interest_id = i.id and p_viewer <> p.id))
             order by i.name)
      from user_interests ui join interests i on i.id = ui.interest_id
      where ui.user_id = p.id
    ), '[]'::jsonb),
    'chemistry', coalesce((
      select jsonb_agg(jsonb_build_object(
               'question_id', q.id, 'category', q.category, 'question', q.question,
               'answer', q.options ->> ca.option_index) order by q.id)
      from chemistry_answers ca join chemistry_questions q on q.id = ca.question_id
      where ca.user_id = p.id and ca.show_on_profile and q.active
    ), '[]'::jsonb),
    -- Only answers both people gave identically are revealed here.
    'shared_answers', case when p_viewer = p.id then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
               'question_id', q.id, 'category', q.category, 'question', q.question,
               'answer', q.options ->> theirs.option_index,
               'starter', replace(q.starter, '{answer}', q.options ->> theirs.option_index)) order by q.id)
      from chemistry_answers theirs
      join chemistry_answers mine
        on mine.question_id = theirs.question_id and mine.option_index = theirs.option_index
      join chemistry_questions q on q.id = theirs.question_id
      where theirs.user_id = p.id and mine.user_id = p_viewer and q.active
    ), '[]'::jsonb) end
  )
  from profiles p
  left join user_settings s on s.user_id = p.id
  left join profiles v on v.id = p_viewer
  where p.id = p_target;
$$;

-- The Discover feed. Keyset-paginated; never returns someone already liked, passed, matched or blocked.
create or replace function public.discover_feed(
  p_limit int default 8,
  p_before_ts timestamptz default null,
  p_before_id uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
  v_me profiles;
  v_pref user_preferences;
  v_my_age int;
  v_result jsonb;
begin
  select * into v_me from profiles where id = v_uid;
  if v_me.onboarding_completed_at is null then
    raise exception 'Finish your profile first' using errcode = '42501';
  end if;
  select * into v_pref from user_preferences where user_id = v_uid;
  v_my_age := age_of(v_me.birth_date);

  select coalesce(jsonb_agg(
           profile_detail(v_uid, c.id, false) || jsonb_build_object('sort_ts', c.sort_ts)
           order by c.sort_ts desc, c.id desc), '[]'::jsonb)
  into v_result
  from (
    select p.id, coalesce(p.last_active_at, p.created_at) as sort_ts
    from profiles p
    join user_settings s on s.user_id = p.id
    join user_preferences tp on tp.user_id = p.id
    where p.id <> v_uid
      and p.status = 'active'
      and p.onboarding_completed_at is not null
      and s.profile_visibility = 'everyone'
      -- my preferences
      and age_of(p.birth_date) between v_pref.min_age and v_pref.max_age
      and (cardinality(v_pref.genders) = 0 or p.gender = any (v_pref.genders))
      and (cardinality(v_pref.intentions) = 0 or p.intentions && v_pref.intentions)
      and (v_pref.city is null or lower(p.city) = lower(v_pref.city))
      and (cardinality(v_pref.interest_ids) = 0 or exists (
            select 1 from user_interests ui
            where ui.user_id = p.id and ui.interest_id = any (v_pref.interest_ids)))
      and (
        v_pref.max_distance_km is null
        or case
             when v_me.lat is not null and p.lat is not null
               then distance_km(v_me.lat, v_me.lng, p.lat, p.lng) <= v_pref.max_distance_km
             else lower(p.city) = lower(v_me.city)
           end
      )
      -- their preferences
      and v_my_age between tp.min_age and tp.max_age
      and (cardinality(tp.genders) = 0 or v_me.gender = any (tp.genders))
      -- history and safety
      and not exists (select 1 from likes l where l.liker_id = v_uid and l.liked_id = p.id)
      and not exists (select 1 from passes ps where ps.passer_id = v_uid and ps.passed_id = p.id)
      and not exists (select 1 from matches m
                      where m.user_a = least(v_uid, p.id) and m.user_b = greatest(v_uid, p.id))
      and not is_blocked_between(v_uid, p.id)
      and not is_contact_blocked_between(v_uid, p.id)
      and (
        p_before_ts is null
        or (coalesce(p.last_active_at, p.created_at), p.id) < (p_before_ts, p_before_id)
      )
    order by coalesce(p.last_active_at, p.created_at) desc, p.id desc
    limit least(greatest(p_limit, 1), 30)
  ) c;

  return v_result;
end;
$$;

create or replace function public.get_profile(p_user uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
  v_match uuid;
  v_perm text;
  v_granted boolean;
begin
  if not can_view_profile(v_uid, p_user) then
    return null;
  end if;
  v_match := active_match_id(v_uid, p_user);
  select status into v_perm from private_photo_permissions where owner_id = p_user and viewer_id = v_uid;
  v_granted := (v_uid = p_user) or (v_perm = 'granted' and v_match is not null);

  return profile_detail(v_uid, p_user, v_granted) || jsonb_build_object(
    'is_me', v_uid = p_user,
    'i_liked', exists (select 1 from likes where liker_id = v_uid and liked_id = p_user),
    'they_liked_me', exists (select 1 from likes where liker_id = p_user and liked_id = v_uid),
    'match_id', v_match,
    'conversation_id', (select id from conversations where match_id = v_match),
    'private_access', case
      when v_uid = p_user then 'owner'
      when v_granted then 'granted'
      -- A declined request looks the same as a pending one: the owner's "no" is not announced.
      when v_perm in ('requested','declined') then 'requested'
      else 'none' end,
    'i_shared_private', exists (
      select 1 from private_photo_permissions
      where owner_id = v_uid and viewer_id = p_user and status = 'granted')
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Likes, passes, matches
-- ---------------------------------------------------------------------------
create or replace function public.like_profile(
  p_target uuid,
  p_target_type text default 'profile',
  p_target_id uuid default null,
  p_comment text default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_active_user();
  v_a uuid;
  v_b uuid;
  v_like_id uuid;
  v_match_id uuid;
  v_conv_id uuid;
  v_recent int;
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
begin
  if p_target is null or p_target = v_uid then
    raise exception 'You cannot like your own profile' using errcode = '22023';
  end if;
  if not can_view_profile(v_uid, p_target) then
    raise exception 'This profile is not available' using errcode = '42501';
  end if;
  if not exists (
    select 1 from profiles
    where id = p_target and status in ('active','under_review') and onboarding_completed_at is not null
  ) then
    raise exception 'This profile is not available' using errcode = '42501';
  end if;

  -- Anti-spam ceiling, far above normal use. Everyone has the same limit.
  select count(*) into v_recent from likes where liker_id = v_uid and created_at > now() - interval '1 day';
  if v_recent >= 300 then
    raise exception 'You have sent a lot of likes today. Try again tomorrow.' using errcode = '54000';
  end if;

  -- Serialise the pair so two simultaneous likes cannot both miss each other.
  v_a := least(v_uid, p_target);
  v_b := greatest(v_uid, p_target);
  perform pg_advisory_xact_lock(hashtextextended(v_a::text || v_b::text, 42));

  insert into likes (liker_id, liked_id, target_type, target_id, comment)
  values (v_uid, p_target, coalesce(p_target_type, 'profile'), p_target_id, v_comment)
  on conflict (liker_id, liked_id) do nothing
  returning id into v_like_id;

  delete from passes where passer_id = v_uid and passed_id = p_target;

  if exists (select 1 from likes where liker_id = p_target and liked_id = v_uid) then
    insert into matches (user_a, user_b) values (v_a, v_b)
    on conflict (user_a, user_b) do update
      set status = 'active', ended_by = null, ended_at = null, created_at = now()
      where matches.status = 'unmatched'
    returning id into v_match_id;

    if v_match_id is not null then
      insert into conversations (match_id, user_a, user_b) values (v_match_id, v_a, v_b)
      on conflict (match_id) do nothing;
      select id into v_conv_id from conversations where match_id = v_match_id;
      perform notify(p_target, 'match', v_uid, v_match_id, jsonb_build_object('conversation_id', v_conv_id));
      perform notify(v_uid, 'match', p_target, v_match_id, jsonb_build_object('conversation_id', v_conv_id));
      insert into analytics_events (user_id, event) values (v_uid, 'match_created');
      return jsonb_build_object('matched', true, 'match_id', v_match_id, 'conversation_id', v_conv_id);
    end if;

    -- Already matched earlier: report the existing match.
    select m.id, c.id into v_match_id, v_conv_id
    from matches m left join conversations c on c.match_id = m.id
    where m.user_a = v_a and m.user_b = v_b and m.status = 'active';
    return jsonb_build_object('matched', v_match_id is not null, 'match_id', v_match_id,
                              'conversation_id', v_conv_id, 'already', true);
  end if;

  if v_like_id is not null then
    perform notify(p_target, 'like', v_uid, v_like_id,
                   jsonb_build_object('target_type', coalesce(p_target_type, 'profile')));
  end if;
  return jsonb_build_object('matched', false, 'like_id', v_like_id);
end;
$$;

create or replace function public.pass_profile(p_target uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
begin
  if p_target is null or p_target = v_uid then return; end if;
  if not exists (select 1 from profiles where id = p_target) then return; end if;
  insert into passes (passer_id, passed_id) values (v_uid, p_target) on conflict do nothing;
end;
$$;

-- Ends a match. Both people stop seeing the conversation; neither is shown the other again.
create or replace function public.unmatch(p_match uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
  v_m matches;
  v_other uuid;
begin
  select * into v_m from matches where id = p_match and v_uid in (user_a, user_b) for update;
  if v_m.id is null then
    raise exception 'Match not found' using errcode = '42501';
  end if;
  if v_m.status = 'unmatched' then return; end if;
  v_other := case when v_m.user_a = v_uid then v_m.user_b else v_m.user_a end;

  update matches set status = 'unmatched', ended_by = v_uid, ended_at = now() where id = p_match;
  delete from likes
  where (liker_id = v_uid and liked_id = v_other) or (liker_id = v_other and liked_id = v_uid);
  insert into passes (passer_id, passed_id) values (v_uid, v_other), (v_other, v_uid) on conflict do nothing;
  delete from private_photo_permissions
  where (owner_id = v_uid and viewer_id = v_other) or (owner_id = v_other and viewer_id = v_uid);
  delete from notifications
  where type in ('match','message','like','photo_request','photo_granted')
    and ((user_id = v_uid and actor_id = v_other) or (user_id = v_other and actor_id = v_uid));
end;
$$;

create or replace function public.block_user(p_target uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
  v_match uuid;
begin
  if p_target is null or p_target = v_uid then
    raise exception 'You cannot block yourself' using errcode = '22023';
  end if;
  if not exists (select 1 from profiles where id = p_target) then return; end if;

  v_match := active_match_id(v_uid, p_target);
  if v_match is not null then
    perform unmatch(v_match);
  end if;
  insert into blocks (blocker_id, blocked_id) values (v_uid, p_target) on conflict do nothing;
  delete from likes
  where (liker_id = v_uid and liked_id = p_target) or (liker_id = p_target and liked_id = v_uid);
  delete from ad_interests ai using personal_ads a
  where ai.ad_id = a.id
    and ((ai.user_id = v_uid and a.user_id = p_target) or (ai.user_id = p_target and a.user_id = v_uid));
  delete from private_photo_permissions
  where (owner_id = v_uid and viewer_id = p_target) or (owner_id = p_target and viewer_id = v_uid);
  delete from notifications
  where (user_id = v_uid and actor_id = p_target) or (user_id = p_target and actor_id = v_uid);
end;
$$;

create or replace function public.unblock_user(p_target uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
begin
  delete from blocks where blocker_id = v_uid and blocked_id = p_target;
end;
$$;

create or replace function public.my_blocks()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', p.id, 'display_name', p.display_name, 'blocked_at', b.created_at)
           order by b.created_at desc)
    from blocks b join profiles p on p.id = b.blocked_id
    where b.blocker_id = v_uid
  ), '[]'::jsonb);
end;
$$;

create or replace function public.add_blocked_contact(p_contact text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
  v_clean text := lower(regexp_replace(btrim(coalesce(p_contact, '')), '\s', '', 'g'));
  v_kind text;
  v_label text;
begin
  if v_clean ~ '^[^@]+@[^@]+\.[a-z]{2,}$' then
    v_kind := 'email';
    v_label := left(v_clean, 1) || '•••@' || split_part(v_clean, '@', 2);
  elsif v_clean ~ '^\+?[0-9]{7,15}$' then
    v_kind := 'phone';
    v_label := '•••• ' || right(v_clean, 3);
  else
    raise exception 'Enter an email address or a phone number with country code' using errcode = '22023';
  end if;
  if (select count(*) from blocked_contacts where user_id = v_uid) >= 500 then
    raise exception 'You can block up to 500 contacts' using errcode = '54000';
  end if;
  insert into blocked_contacts (user_id, kind, contact_hash, label)
  values (v_uid, v_kind, hash_contact(v_clean), v_label)
  on conflict (user_id, contact_hash) do nothing;
end;
$$;

create or replace function public.my_matches()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'match_id', m.id,
             'conversation_id', c.id,
             'matched_at', m.created_at,
             'has_messages', c.last_message_at is not null,
             'profile', profile_card(o.other_id))
           order by m.created_at desc)
    from matches m
    cross join lateral (select case when m.user_a = v_uid then m.user_b else m.user_a end as other_id) o
    left join conversations c on c.match_id = m.id
    join profiles op on op.id = o.other_id
    where v_uid in (m.user_a, m.user_b)
      and m.status = 'active'
      and op.status not in ('suspended','banned')
  ), '[]'::jsonb);
end;
$$;

-- People who liked me and are still waiting for an answer.
create or replace function public.likes_received()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'like_id', l.id,
             'created_at', l.created_at,
             'target_type', l.target_type,
             'comment', l.comment,
             'context', case l.target_type
               when 'prompt' then (
                 select pr.text from profile_prompts pp join prompts pr on pr.id = pp.prompt_id
                 where pp.id = l.target_id and pp.user_id = v_uid)
               when 'ad' then (select a.title from personal_ads a where a.id = l.target_id and a.user_id = v_uid)
               when 'photo' then (
                 select ph.storage_path from profile_photos ph where ph.id = l.target_id and ph.user_id = v_uid)
             end,
             'profile', profile_card(l.liker_id))
           order by l.created_at desc)
    from likes l
    join profiles p on p.id = l.liker_id
    where l.liked_id = v_uid
      and p.status in ('active','under_review')
      and p.onboarding_completed_at is not null
      and not is_blocked_between(v_uid, l.liker_id)
      and not exists (select 1 from likes mine where mine.liker_id = v_uid and mine.liked_id = l.liker_id)
      and not exists (select 1 from passes ps where ps.passer_id = v_uid and ps.passed_id = l.liker_id)
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Private photos (consent-based)
-- ---------------------------------------------------------------------------
create or replace function public.request_private_photos(p_owner uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_active_user();
begin
  if active_match_id(v_uid, p_owner) is null then
    raise exception 'You can only ask a match to share private photos' using errcode = '42501';
  end if;
  insert into private_photo_permissions (owner_id, viewer_id, status)
  values (p_owner, v_uid, 'requested')
  on conflict (owner_id, viewer_id) do nothing;
  if found then
    perform notify(p_owner, 'photo_request', v_uid, null);
  end if;
end;
$$;

-- The owner decides. p_grant = true shares, false declines or revokes.
create or replace function public.set_private_photo_access(p_viewer uuid, p_grant boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
begin
  if p_grant then
    if active_match_id(v_uid, p_viewer) is null then
      raise exception 'You can only share private photos with a match' using errcode = '42501';
    end if;
    insert into private_photo_permissions (owner_id, viewer_id, status)
    values (v_uid, p_viewer, 'granted')
    on conflict (owner_id, viewer_id) do update set status = 'granted';
    perform notify(p_viewer, 'photo_granted', v_uid, null);
  else
    update private_photo_permissions set status = 'declined'
    where owner_id = v_uid and viewer_id = p_viewer;
  end if;
  delete from notifications
  where user_id = v_uid and actor_id = p_viewer and type = 'photo_request';
end;
$$;

-- Used by Storage policies: may the current user download this object from the photos bucket?
create or replace function public.can_view_photo(p_path text)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_ph profile_photos;
begin
  if v_uid is null then return false; end if;
  select * into v_ph from profile_photos where storage_path = p_path;
  if v_ph.id is null then return false; end if;
  if v_ph.user_id = v_uid or is_admin(v_uid) then return true; end if;
  if v_ph.moderation_status <> 'approved' then return false; end if;
  if not can_view_profile(v_uid, v_ph.user_id) then return false; end if;
  if not v_ph.is_private then return true; end if;
  return active_match_id(v_uid, v_ph.user_id) is not null and exists (
    select 1 from private_photo_permissions
    where owner_id = v_ph.user_id and viewer_id = v_uid and status = 'granted');
end;
$$;

-- ---------------------------------------------------------------------------
-- Conversations and messages
-- ---------------------------------------------------------------------------
create or replace function public.is_conversation_participant(p_conversation uuid, p_user uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from conversations c join matches m on m.id = c.match_id
    where c.id = p_conversation and p_user in (c.user_a, c.user_b) and m.status = 'active'
  );
$$;

-- May this person post into this conversation right now?
create or replace function public.can_send_message(p_conversation uuid, p_user uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from conversations c
    join matches m on m.id = c.match_id
    join profiles me on me.id = p_user
    join profiles other on other.id = case when c.user_a = p_user then c.user_b else c.user_a end
    where c.id = p_conversation
      and p_user in (c.user_a, c.user_b)
      and m.status = 'active'
      and me.status in ('active','under_review')
      and other.status not in ('suspended','banned')
      and not is_blocked_between(c.user_a, c.user_b)
  );
$$;

create or replace function public.guard_message()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_count int;
  v_account_age interval;
begin
  -- Server-side authorization: never trust the client, and do not rely on RLS alone.
  if not can_send_message(new.conversation_id, new.sender_id) then
    raise exception 'You can only message people you are matched with' using errcode = '42501';
  end if;
  if auth.uid() is not null and new.sender_id <> auth.uid() then
    raise exception 'Sender mismatch' using errcode = '42501';
  end if;

  new.created_at := now();
  new.deleted_at := null;
  if new.kind = 'text' then
    new.body := btrim(new.body);
    new.media_path := null;
    new.media_duration_ms := null;
  else
    if split_part(new.media_path, '/', 1) <> new.conversation_id::text
       or split_part(new.media_path, '/', 2) <> new.sender_id::text then
      raise exception 'Attachment path is not valid for this conversation' using errcode = '42501';
    end if;
    new.body := nullif(btrim(coalesce(new.body, '')), '');
  end if;

  -- Rate limits.
  select count(*) into v_count from messages
  where sender_id = new.sender_id and created_at > now() - interval '1 minute';
  if v_count >= 30 then
    raise exception 'You are sending messages too quickly. Wait a moment.' using errcode = '54000';
  end if;
  select count(*) into v_count from messages
  where sender_id = new.sender_id and created_at > now() - interval '1 day';
  if v_count >= 3000 then
    raise exception 'Daily message limit reached' using errcode = '54000';
  end if;

  -- Copy-paste spam: the same text sent to many different people in a short time.
  if new.kind = 'text' and char_length(new.body) >= 20 then
    select count(distinct conversation_id) into v_count from messages
    where sender_id = new.sender_id
      and created_at > now() - interval '10 minutes'
      and body = new.body
      and conversation_id <> new.conversation_id;
    select now() - created_at into v_account_age from profiles where id = new.sender_id;
    if v_count >= (case when v_account_age < interval '2 days' then 3 else 8 end) then
      raise exception 'That message looks like spam. Write something personal instead.' using errcode = '54000';
    end if;
  end if;
  return new;
end;
$$;

create trigger messages_guard before insert on public.messages
  for each row execute function public.guard_message();

create or replace function public.after_message_insert()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_c conversations;
  v_other uuid;
  v_first boolean;
begin
  select * into v_c from conversations where id = new.conversation_id for update;
  v_other := case when v_c.user_a = new.sender_id then v_c.user_b else v_c.user_a end;
  v_first := not exists (
    select 1 from messages where conversation_id = new.conversation_id and id <> new.id);

  update conversations
  set last_message_at = new.created_at,
      a_last_read_at = case when user_a = new.sender_id then new.created_at else a_last_read_at end,
      b_last_read_at = case when user_b = new.sender_id then new.created_at else b_last_read_at end
  where id = new.conversation_id;

  -- One unread message notification per conversation at a time. No message text is copied.
  if not exists (
    select 1 from notifications
    where user_id = v_other and type = 'message' and entity_id = new.conversation_id and read_at is null
  ) then
    perform notify(v_other, 'message', new.sender_id, new.conversation_id);
  end if;

  insert into analytics_events (user_id, event)
  values (new.sender_id, case when v_first then 'first_message_sent' else 'conversation_continued' end);
  return null;
end;
$$;

create trigger messages_after_insert after insert on public.messages
  for each row execute function public.after_message_insert();

create or replace function public.delete_message(p_message uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
  v_path text;
begin
  select media_path into v_path from messages where id = p_message and sender_id = v_uid;
  if not found then
    raise exception 'You can only delete your own messages' using errcode = '42501';
  end if;
  update messages
  set deleted_at = now(), body = null, media_path = null, media_duration_ms = null
  where id = p_message and sender_id = v_uid and deleted_at is null;
  -- The caller removes the stored file at this path.
  return v_path;
end;
$$;

create or replace function public.mark_conversation_read(p_conversation uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
begin
  update conversations
  set a_last_read_at = case when user_a = v_uid then now() else a_last_read_at end,
      b_last_read_at = case when user_b = v_uid then now() else b_last_read_at end
  where id = p_conversation and v_uid in (user_a, user_b);
  update notifications set read_at = now()
  where user_id = v_uid and type = 'message' and entity_id = p_conversation and read_at is null;
end;
$$;

create or replace function public.my_conversations()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
begin
  return coalesce((
    select jsonb_agg(row_to_json(x) order by x.sort_ts desc)
    from (
      select c.id as conversation_id,
             c.match_id,
             coalesce(c.last_message_at, c.created_at) as sort_ts,
             c.last_message_at,
             profile_card(o.other_id) as profile,
             (select jsonb_build_object(
                       'kind', lm.kind,
                       'body', case when lm.deleted_at is null then left(lm.body, 140) end,
                       'deleted', lm.deleted_at is not null,
                       'sender_id', lm.sender_id,
                       'created_at', lm.created_at)
              from messages lm where lm.conversation_id = c.id
              order by lm.created_at desc limit 1) as last_message,
             (select count(*) from messages um
              where um.conversation_id = c.id
                and um.sender_id <> v_uid
                and um.deleted_at is null
                and um.created_at > coalesce(
                      case when c.user_a = v_uid then c.a_last_read_at else c.b_last_read_at end,
                      'epoch'::timestamptz)) as unread_count
      from conversations c
      join matches m on m.id = c.match_id
      cross join lateral (select case when c.user_a = v_uid then c.user_b else c.user_a end as other_id) o
      join profiles op on op.id = o.other_id
      where v_uid in (c.user_a, c.user_b)
        and m.status = 'active'
        and op.status not in ('suspended','banned')
    ) x
  ), '[]'::jsonb);
end;
$$;

create or replace function public.conversation_detail(p_conversation uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
  v_c conversations;
  v_other uuid;
  v_receipts boolean;
begin
  select c.* into v_c
  from conversations c join matches m on m.id = c.match_id
  where c.id = p_conversation and v_uid in (c.user_a, c.user_b) and m.status = 'active';
  if v_c.id is null then return null; end if;
  v_other := case when v_c.user_a = v_uid then v_c.user_b else v_c.user_a end;
  if exists (select 1 from profiles where id = v_other and status in ('suspended','banned')) then
    return null;
  end if;

  -- Read receipts are mutual: you only see them if you also send them.
  select bool_and(read_receipts) into v_receipts from user_settings where user_id in (v_uid, v_other);

  return jsonb_build_object(
    'conversation_id', v_c.id,
    'match_id', v_c.match_id,
    'profile', profile_card(v_other),
    'can_send', can_send_message(v_c.id, v_uid),
    'read_receipts', coalesce(v_receipts, false),
    'other_last_read_at', case when coalesce(v_receipts, false)
      then (case when v_c.user_a = v_other then v_c.a_last_read_at else v_c.b_last_read_at end) end,
    'i_shared_private', exists (
      select 1 from private_photo_permissions
      where owner_id = v_uid and viewer_id = v_other and status = 'granted'),
    'private_access', coalesce((
      select status from private_photo_permissions where owner_id = v_other and viewer_id = v_uid), 'none')
  );
end;
$$;

create or replace function public.unread_counts()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('messages', 0, 'notifications', 0, 'likes', 0);
  end if;
  return jsonb_build_object(
    'messages', (
      select count(*) from messages um
      join conversations c on c.id = um.conversation_id
      join matches m on m.id = c.match_id
      where v_uid in (c.user_a, c.user_b) and m.status = 'active'
        and um.sender_id <> v_uid and um.deleted_at is null
        and um.created_at > coalesce(
              case when c.user_a = v_uid then c.a_last_read_at else c.b_last_read_at end,
              'epoch'::timestamptz)),
    'notifications', (
      select count(*) from notifications where user_id = v_uid and read_at is null and type <> 'message'),
    'likes', (
      select count(*) from likes l
      where l.liked_id = v_uid
        and not exists (select 1 from likes mine where mine.liker_id = v_uid and mine.liked_id = l.liker_id)
        and not exists (select 1 from passes ps where ps.passer_id = v_uid and ps.passed_id = l.liker_id)
        and not is_blocked_between(v_uid, l.liker_id))
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Personal Ads
-- ---------------------------------------------------------------------------
create or replace function public.guard_personal_ad()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_privileged boolean :=
    auth.uid() is null or coalesce(current_setting('after.privileged', true), '') = 'on';
  v_flags text[];
  v_count int;
begin
  new.title := btrim(new.title);
  new.description := btrim(new.description);
  new.city := btrim(new.city);
  new.area := nullif(btrim(coalesce(new.area, '')), '');

  if v_privileged then return new; end if;

  if tg_op = 'INSERT' then
    perform require_active_user();
    select count(*) into v_count from personal_ads
    where user_id = new.user_id and created_at > now() - interval '1 day';
    if v_count >= 5 then
      raise exception 'You can publish up to five ads a day' using errcode = '54000';
    end if;
    select count(*) into v_count from personal_ads
    where user_id = new.user_id and is_active and expires_at > now() and moderation_status <> 'removed';
    if v_count >= 3 then
      raise exception 'You can have three active ads at a time. Deactivate one first.' using errcode = '54000';
    end if;
    new.created_at := now();
  else
    new.user_id := old.user_id;
    new.created_at := old.created_at;
    if old.moderation_status = 'removed' then
      raise exception 'This ad was removed by moderation and cannot be edited' using errcode = '42501';
    end if;
  end if;

  if new.expires_at > now() + interval '30 days' then
    new.expires_at := now() + interval '30 days';
  end if;

  v_flags := screen_text(new.title || ' ' || new.description || ' ' || coalesce(new.area, '') || ' ' || new.availability);
  new.moderation_flags := v_flags;
  if cardinality(v_flags) > 0 then
    new.moderation_status := 'pending_review';
  elsif tg_op = 'INSERT' then
    new.moderation_status := 'approved';
  elsif new.title is distinct from old.title or new.description is distinct from old.description then
    new.moderation_status := 'approved';
  else
    new.moderation_status := old.moderation_status;
  end if;
  return new;
end;
$$;

create trigger personal_ads_guard before insert or update on public.personal_ads
  for each row execute function public.guard_personal_ad();

create or replace function public.browse_ads(
  p_category text default null,
  p_city text default null,
  p_intention text default null,
  p_limit int default 20,
  p_before timestamptz default null)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
  v_age int;
begin
  select age_of(birth_date) into v_age from profiles where id = v_uid;
  return coalesce((
    select jsonb_agg(row_to_json(x) order by x.created_at desc)
    from (
      select a.id, a.title, a.description, a.category, a.city, a.area, a.availability,
             a.min_age, a.max_age, a.intention, a.created_at, a.expires_at,
             profile_card(a.user_id) as owner,
             exists (select 1 from ad_interests ai where ai.ad_id = a.id and ai.user_id = v_uid) as i_am_interested
      from personal_ads a
      join profiles p on p.id = a.user_id
      where a.is_active
        and a.moderation_status = 'approved'
        and a.expires_at > now()
        and a.user_id <> v_uid
        and p.status = 'active'
        and (v_age is null or v_age between a.min_age and a.max_age)
        and (p_category is null or a.category = p_category)
        and (p_intention is null or a.intention = p_intention)
        and (p_city is null or btrim(p_city) = '' or lower(a.city) like lower(btrim(p_city)) || '%')
        and (p_before is null or a.created_at < p_before)
        and can_view_profile(v_uid, a.user_id)
      order by a.created_at desc
      limit least(greatest(p_limit, 1), 50)
    ) x
  ), '[]'::jsonb);
end;
$$;

create or replace function public.my_ads()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
begin
  return coalesce((
    select jsonb_agg(to_jsonb(a) || jsonb_build_object(
             'interest_count', (select count(*) from ad_interests ai where ai.ad_id = a.id))
           order by a.created_at desc)
    from personal_ads a where a.user_id = v_uid
  ), '[]'::jsonb);
end;
$$;

-- Expressing interest in an ad is a like on its author, tagged with the ad.
create or replace function public.express_ad_interest(p_ad uuid, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_active_user();
  v_ad personal_ads;
  v_result jsonb;
  v_inserted boolean;
begin
  select * into v_ad from personal_ads
  where id = p_ad and is_active and moderation_status = 'approved' and expires_at > now();
  if v_ad.id is null then
    raise exception 'This ad is no longer available' using errcode = '42501';
  end if;
  if v_ad.user_id = v_uid then
    raise exception 'This is your own ad' using errcode = '22023';
  end if;

  insert into ad_interests (ad_id, user_id, note)
  values (p_ad, v_uid, nullif(btrim(coalesce(p_note, '')), ''))
  on conflict (ad_id, user_id) do nothing;
  v_inserted := found;

  v_result := like_profile(v_ad.user_id, 'ad', p_ad, p_note);
  if v_inserted then
    perform notify(v_ad.user_id, 'ad_interest', v_uid, p_ad, jsonb_build_object('title', v_ad.title));
    -- like_profile already queued a generic "like" notification; the ad one replaces it.
    delete from notifications
    where user_id = v_ad.user_id and actor_id = v_uid and type = 'like'
      and created_at > now() - interval '5 seconds';
    insert into analytics_events (user_id, event, props)
    values (v_uid, 'personal_ad_interest', jsonb_build_object('category', v_ad.category));
  end if;
  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reports and automatic safeguards
-- ---------------------------------------------------------------------------
create or replace function public.submit_report(
  p_reported_user uuid,
  p_target_type text,
  p_target_id uuid,
  p_category text,
  p_details text default null)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
  v_id uuid;
  v_count int;
  v_status text;
begin
  if p_reported_user is null or p_reported_user = v_uid then
    raise exception 'Choose who you are reporting' using errcode = '22023';
  end if;
  if not exists (select 1 from profiles where id = p_reported_user) then
    raise exception 'Account not found' using errcode = '22023';
  end if;
  select count(*) into v_count from reports
  where reporter_id = v_uid and created_at > now() - interval '1 day';
  if v_count >= 20 then
    raise exception 'You have sent many reports today. Our team is reviewing them.' using errcode = '54000';
  end if;

  -- The reported item must belong to the reported person, and be something the reporter could see.
  if p_target_type = 'message' then
    if not exists (
      select 1 from messages m
      where m.id = p_target_id and m.sender_id = p_reported_user
        and is_conversation_participant(m.conversation_id, v_uid)) then
      raise exception 'Message not found' using errcode = '22023';
    end if;
  elsif p_target_type = 'conversation' then
    if not exists (
      select 1 from conversations c
      where c.id = p_target_id and v_uid in (c.user_a, c.user_b) and p_reported_user in (c.user_a, c.user_b)) then
      raise exception 'Conversation not found' using errcode = '22023';
    end if;
  elsif p_target_type = 'ad' then
    if not exists (select 1 from personal_ads where id = p_target_id and user_id = p_reported_user) then
      raise exception 'Ad not found' using errcode = '22023';
    end if;
  elsif p_target_type = 'photo' then
    if not exists (select 1 from profile_photos where id = p_target_id and user_id = p_reported_user) then
      raise exception 'Photo not found' using errcode = '22023';
    end if;
  end if;

  insert into reports (reporter_id, reported_user_id, target_type, target_id, category, details)
  values (v_uid, p_reported_user, p_target_type, p_target_id, p_category,
          nullif(btrim(coalesce(p_details, '')), ''))
  on conflict do nothing
  returning id into v_id;

  if v_id is null then
    raise exception 'You have already reported this. Our team is reviewing it.' using errcode = '23505';
  end if;

  -- Automatic holding states while a human reviews. These never ban anyone on their own.
  select status into v_status from profiles where id = p_reported_user;
  select count(distinct reporter_id) into v_count from reports
  where reported_user_id = p_reported_user and status in ('open','reviewing');

  if v_status = 'active' and (p_category in ('underage','threats_extortion') or v_count >= 3) then
    perform set_config('after.privileged', 'on', true);
    update profiles
    set status = case when p_category = 'underage' or v_count >= 5 then 'restricted' else 'under_review' end
    where id = p_reported_user;
    perform set_config('after.privileged', 'off', true);
    insert into moderation_actions (user_id, action, from_status, to_status, reason, report_id)
    values (p_reported_user, 'auto_flag', v_status,
            case when p_category = 'underage' or v_count >= 5 then 'restricted' else 'under_review' end,
            'Automatic hold pending review: ' || p_category, v_id);
  end if;
  return v_id;
end;
$$;

create or replace function public.request_verification(p_kind text, p_selfie_path text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
  v_id uuid;
begin
  if p_kind not in ('photo','age') then
    raise exception 'Unknown verification type' using errcode = '22023';
  end if;
  if p_selfie_path is null or split_part(p_selfie_path, '/', 1) <> v_uid::text then
    raise exception 'Upload a photo first' using errcode = '22023';
  end if;
  if (select count(*) from verification_requests
      where user_id = v_uid and created_at > now() - interval '7 days') >= 5 then
    raise exception 'Too many verification attempts this week' using errcode = '54000';
  end if;
  insert into verification_requests (user_id, kind, selfie_path)
  values (v_uid, p_kind, p_selfie_path)
  on conflict do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'You already have a request waiting for review' using errcode = '23505';
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Analytics (first-party)
-- ---------------------------------------------------------------------------
-- At most six chemistry answers may be shown on a profile. Enforced here, not only in the UI.
create or replace function public.guard_chemistry_answer()
returns trigger language plpgsql as $$
begin
  if new.show_on_profile and (tg_op = 'INSERT' or not old.show_on_profile) then
    if (select count(*) from public.chemistry_answers
        where user_id = new.user_id and show_on_profile and question_id <> new.question_id) >= 6 then
      raise exception 'You can show up to six answers on your profile' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger chemistry_answers_guard before insert or update on public.chemistry_answers
  for each row execute function public.guard_chemistry_answer();

create or replace function public.track_event(p_event text, p_props jsonb default '{}')
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_props jsonb := '{}';
begin
  if p_event not in (
    'registration_started','registration_completed','profile_completed','first_discovery_session',
    'like_sent','match_created','first_message_sent','conversation_continued',
    'personal_ad_published','personal_ad_interest','user_returned','account_deleted',
    'pwa_installed') then
    return;
  end if;
  if v_uid is not null and exists (
    select 1 from user_settings where user_id = v_uid and analytics_opt_out) then
    return;
  end if;
  -- Keep only small, non-identifying properties.
  select coalesce(jsonb_object_agg(key, value), '{}') into v_props
  from jsonb_each(coalesce(p_props, '{}'))
  where key in ('method','category','target_type','source','step')
    and jsonb_typeof(value) in ('string','number','boolean')
    and char_length(value::text) <= 42;
  insert into analytics_events (user_id, event, props) values (v_uid, p_event, v_props);
end;
$$;

-- ---------------------------------------------------------------------------
-- Data export
-- ---------------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := require_user();
begin
  return jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) - 'role' from profiles p where p.id = v_uid),
    'settings', (select to_jsonb(s) from user_settings s where s.user_id = v_uid),
    'preferences', (select to_jsonb(s) from user_preferences s where s.user_id = v_uid),
    'photos', coalesce((select jsonb_agg(to_jsonb(x)) from profile_photos x where x.user_id = v_uid), '[]'),
    'interests', coalesce((select jsonb_agg(i.name) from user_interests ui
                           join interests i on i.id = ui.interest_id where ui.user_id = v_uid), '[]'),
    'prompts', coalesce((select jsonb_agg(jsonb_build_object('prompt', pr.text, 'answer', pp.answer))
                         from profile_prompts pp join prompts pr on pr.id = pp.prompt_id
                         where pp.user_id = v_uid), '[]'),
    'chemistry_answers', coalesce((
      select jsonb_agg(jsonb_build_object('question', q.question, 'answer', q.options ->> ca.option_index,
                                          'show_on_profile', ca.show_on_profile))
      from chemistry_answers ca join chemistry_questions q on q.id = ca.question_id
      where ca.user_id = v_uid), '[]'),
    'likes_sent', coalesce((select jsonb_agg(jsonb_build_object(
        'to', l.liked_id, 'target_type', l.target_type, 'comment', l.comment, 'created_at', l.created_at))
      from likes l where l.liker_id = v_uid), '[]'),
    'matches', coalesce((select jsonb_agg(jsonb_build_object(
        'match_id', m.id, 'status', m.status, 'created_at', m.created_at))
      from matches m where v_uid in (m.user_a, m.user_b)), '[]'),
    'messages_sent', coalesce((select jsonb_agg(jsonb_build_object(
        'conversation_id', m.conversation_id, 'kind', m.kind, 'body', m.body,
        'created_at', m.created_at, 'deleted_at', m.deleted_at) order by m.created_at)
      from messages m where m.sender_id = v_uid), '[]'),
    'personal_ads', coalesce((select jsonb_agg(to_jsonb(a)) from personal_ads a where a.user_id = v_uid), '[]'),
    'blocked_accounts', coalesce((select jsonb_agg(b.blocked_id) from blocks b where b.blocker_id = v_uid), '[]'),
    'blocked_contacts', coalesce((select jsonb_agg(jsonb_build_object('kind', bc.kind, 'label', bc.label))
                                  from blocked_contacts bc where bc.user_id = v_uid), '[]'),
    'reports_filed', coalesce((select jsonb_agg(jsonb_build_object(
        'category', r.category, 'details', r.details, 'status', r.status, 'created_at', r.created_at))
      from reports r where r.reporter_id = v_uid), '[]')
  );
end;
$$;
