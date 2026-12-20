-- AFTER — administration
-- Every function here starts with require_admin(). Roles are only ever assigned by SQL
-- run with the service role (see docs/SECURITY.md); there is no client path to become an admin.

create or replace function public.audit(p_action text, p_target_type text, p_target_id text, p_details jsonb default '{}')
returns void
language sql security definer set search_path = public
as $$
  insert into admin_audit_logs (admin_id, action, target_type, target_id, details)
  values (auth.uid(), p_action, p_target_type, p_target_id, coalesce(p_details, '{}'));
$$;

create or replace function public.admin_metrics()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  perform require_admin();
  return jsonb_build_object(
    'total_registrations', (select count(*) from profiles),
    'registrations_today', (select count(*) from profiles where created_at >= date_trunc('day', now())),
    'registrations_7d', (select count(*) from profiles where created_at >= now() - interval '7 days'),
    'registrations_30d', (select count(*) from profiles where created_at >= now() - interval '30 days'),
    'active_today', (select count(*) from profiles where last_active_at >= now() - interval '1 day'),
    'active_7d', (select count(*) from profiles where last_active_at >= now() - interval '7 days'),
    'active_30d', (select count(*) from profiles where last_active_at >= now() - interval '30 days'),
    'completed_profiles', (select count(*) from profiles where onboarding_completed_at is not null),
    'verified_profiles', (select count(*) from profiles where is_verified),
    'total_matches', (select count(*) from matches),
    'active_matches', (select count(*) from matches where status = 'active'),
    'total_conversations', (select count(*) from conversations where last_message_at is not null),
    'messages_sent', (select count(*) from messages),
    'messages_7d', (select count(*) from messages where created_at >= now() - interval '7 days'),
    'likes_sent', (select count(*) from likes),
    'active_ads', (select count(*) from personal_ads
                   where is_active and moderation_status = 'approved' and expires_at > now()),
    'ads_pending_review', (select count(*) from personal_ads where moderation_status = 'pending_review'),
    'reports_total', (select count(*) from reports),
    'reports_open', (select count(*) from reports where status in ('open','reviewing')),
    'verifications_pending', (select count(*) from verification_requests where status = 'pending'),
    'accounts_by_status', coalesce((
      select jsonb_object_agg(status, n) from (select status, count(*) n from profiles group by status) s), '{}'),
    'suspended_accounts', (select count(*) from profiles where status in ('suspended','banned')),
    'cities', coalesce((
      select jsonb_agg(jsonb_build_object('city', city, 'count', n) order by n desc)
      from (select coalesce(initcap(lower(city)), 'Not set') as city, count(*) n
            from profiles group by 1 order by n desc limit 15) c), '[]'),
    'genders', coalesce((
      select jsonb_agg(jsonb_build_object('gender', gender, 'count', n) order by n desc)
      from (select coalesce(gender, 'not_set') as gender, count(*) n from profiles group by 1) g), '[]'),
    'registrations_by_day', coalesce((
      select jsonb_agg(jsonb_build_object('day', d::date, 'count', coalesce(n, 0)) order by d)
      from generate_series(date_trunc('day', now()) - interval '29 days', date_trunc('day', now()), interval '1 day') d
      left join (select date_trunc('day', created_at) as day, count(*) n from profiles group by 1) r on r.day = d
    ), '[]')
  );
end;
$$;

create or replace function public.admin_analytics(p_days int default 30)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_days int := least(greatest(coalesce(p_days, 30), 1), 180);
  v_since timestamptz := date_trunc('day', now()) - make_interval(days => v_days - 1);
begin
  perform require_admin();
  return jsonb_build_object(
    'days', v_days,
    'totals', coalesce((
      select jsonb_object_agg(event, n)
      from (select event, count(*) n from analytics_events where created_at >= v_since group by event) t), '{}'),
    'unique_users', coalesce((
      select jsonb_object_agg(event, n)
      from (select event, count(distinct user_id) n from analytics_events
            where created_at >= v_since and user_id is not null group by event) t), '{}'),
    'by_day', coalesce((
      select jsonb_agg(jsonb_build_object('day', day, 'events', events) order by day)
      from (
        select d::date as day,
               coalesce((select jsonb_object_agg(e.event, e.n)
                         from (select event, count(*) n from analytics_events
                               where created_at >= d and created_at < d + interval '1 day'
                               group by event) e), '{}') as events
        from generate_series(v_since, date_trunc('day', now()), interval '1 day') d
      ) s), '[]')
  );
end;
$$;

create or replace function public.admin_search_users(
  p_query text default null, p_status text default null, p_limit int default 30, p_offset int default 0)
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
begin
  perform require_admin();
  return coalesce((
    select jsonb_agg(row_to_json(x))
    from (
      select p.id, p.display_name, public.age_of(p.birth_date) as age, p.gender, p.city, p.status, p.role,
             p.is_verified, p.created_at, p.last_active_at,
             p.onboarding_completed_at is not null as completed,
             u.email, public.primary_photo_path(p.id) as photo_path,
             (select count(*) from public.reports r
              where r.reported_user_id = p.id and r.status in ('open','reviewing')) as open_reports
      from public.profiles p
      left join auth.users u on u.id = p.id
      where (p_status is null or p.status = p_status)
        and (v_q is null
             or p.display_name ilike '%' || v_q || '%'
             or p.city ilike '%' || v_q || '%'
             or u.email ilike '%' || v_q || '%'
             or p.id::text = v_q)
      order by p.created_at desc
      limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
    ) x
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_get_user(p_user uuid)
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_admin uuid := public.require_admin();
begin
  perform public.audit('view_user', 'profile', p_user::text);
  return (
    select jsonb_build_object(
      'profile', to_jsonb(p) - 'lat' - 'lng',
      'age', public.age_of(p.birth_date),
      'email', u.email,
      'phone_on_file', u.phone is not null,
      'email_confirmed', u.email_confirmed_at is not null,
      'photos', coalesce((select jsonb_agg(to_jsonb(ph) order by ph.is_private, ph.position)
                          from public.profile_photos ph where ph.user_id = p.id), '[]'),
      'prompts', coalesce((select jsonb_agg(jsonb_build_object('prompt', pr.text, 'answer', pp.answer))
                           from public.profile_prompts pp join public.prompts pr on pr.id = pp.prompt_id
                           where pp.user_id = p.id), '[]'),
      'ads', coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc)
                       from public.personal_ads a where a.user_id = p.id), '[]'),
      'reports_against', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', r.id, 'category', r.category, 'target_type', r.target_type, 'details', r.details,
                 'status', r.status, 'created_at', r.created_at) order by r.created_at desc)
        from public.reports r where r.reported_user_id = p.id), '[]'),
      'reports_filed', (select count(*) from public.reports r where r.reporter_id = p.id),
      'moderation_history', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'action', ma.action, 'from_status', ma.from_status, 'to_status', ma.to_status,
                 'reason', ma.reason, 'created_at', ma.created_at,
                 'admin', (select display_name from public.profiles where id = ma.admin_id))
               order by ma.created_at desc)
        from public.moderation_actions ma where ma.user_id = p.id), '[]'),
      'counts', jsonb_build_object(
        'likes_sent', (select count(*) from public.likes where liker_id = p.id),
        'likes_received', (select count(*) from public.likes where liked_id = p.id),
        'matches', (select count(*) from public.matches where p.id in (user_a, user_b)),
        'messages_sent', (select count(*) from public.messages where sender_id = p.id),
        'blocked_by', (select count(*) from public.blocks where blocked_id = p.id))
    )
    from public.profiles p left join auth.users u on u.id = p.id
    where p.id = p_user
  );
end;
$$;

create or replace function public.admin_set_user_status(p_user uuid, p_status text, p_reason text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_admin uuid := require_admin();
  v_old text;
  v_role text;
begin
  if p_status not in ('active','under_review','restricted','suspended','banned') then
    raise exception 'Unknown status' using errcode = '22023';
  end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'Give a reason for the record' using errcode = '22023';
  end if;
  if p_user = v_admin then
    raise exception 'You cannot change your own status' using errcode = '42501';
  end if;
  select status, role into v_old, v_role from profiles where id = p_user for update;
  if v_old is null then
    raise exception 'Account not found' using errcode = '22023';
  end if;
  if v_role = 'admin' and (select role from profiles where id = v_admin) <> 'admin' then
    raise exception 'Only an admin can act on another admin' using errcode = '42501';
  end if;
  if v_old = p_status then return; end if;

  perform set_config('after.privileged', 'on', true);
  update profiles set status = p_status where id = p_user;
  perform set_config('after.privileged', 'off', true);

  insert into moderation_actions (user_id, admin_id, action, from_status, to_status, reason)
  values (p_user, v_admin, 'status_change', v_old, p_status, p_reason);
  perform audit('set_user_status', 'profile', p_user::text,
                jsonb_build_object('from', v_old, 'to', p_status, 'reason', p_reason));
  insert into notifications (user_id, type, data)
  values (p_user, 'moderation', jsonb_build_object('status', p_status));
end;
$$;

create or replace function public.admin_list_reports(p_status text default 'open', p_limit int default 50)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  perform require_admin();
  return coalesce((
    select jsonb_agg(row_to_json(x))
    from (
      select r.id, r.target_type, r.target_id, r.category, r.details, r.status,
             r.resolution_note, r.created_at, r.resolved_at,
             profile_card(r.reporter_id) as reporter,
             profile_card(r.reported_user_id) || jsonb_build_object(
               'status', (select status from profiles where id = r.reported_user_id)) as reported,
             (select count(*) from reports r2
              where r2.reported_user_id = r.reported_user_id and r2.status in ('open','reviewing')) as open_against_user,
             case r.target_type
               when 'ad' then (select jsonb_build_object('title', a.title, 'description', a.description,
                                                         'moderation_status', a.moderation_status)
                               from personal_ads a where a.id = r.target_id)
               when 'photo' then (select jsonb_build_object('path', ph.storage_path, 'is_private', ph.is_private,
                                                            'moderation_status', ph.moderation_status)
                                  from profile_photos ph where ph.id = r.target_id)
               -- Only the single reported message is disclosed to moderators.
               when 'message' then (select jsonb_build_object('kind', m.kind, 'body', m.body,
                                                              'deleted', m.deleted_at is not null,
                                                              'created_at', m.created_at)
                                    from messages m where m.id = r.target_id)
             end as context
      from reports r
      where (p_status is null or p_status = 'all' or r.status = p_status
             or (p_status = 'open' and r.status = 'reviewing'))
      order by r.created_at desc
      limit least(greatest(p_limit, 1), 200)
    ) x
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_resolve_report(p_report uuid, p_status text, p_note text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_admin uuid := require_admin();
  v_r reports;
begin
  if p_status not in ('reviewing','resolved','dismissed','open') then
    raise exception 'Unknown report status' using errcode = '22023';
  end if;
  select * into v_r from reports where id = p_report for update;
  if v_r.id is null then
    raise exception 'Report not found' using errcode = '22023';
  end if;
  update reports
  set status = p_status,
      resolution_note = coalesce(nullif(btrim(coalesce(p_note, '')), ''), resolution_note),
      resolved_by = case when p_status in ('resolved','dismissed') then v_admin else null end,
      resolved_at = case when p_status in ('resolved','dismissed') then now() else null end
  where id = p_report;
  insert into moderation_actions (user_id, admin_id, action, reason, report_id)
  values (v_r.reported_user_id, v_admin, 'report_resolved', p_status || coalesce(': ' || p_note, ''), p_report);
  perform audit('resolve_report', 'report', p_report::text, jsonb_build_object('status', p_status, 'note', p_note));
end;
$$;

create or replace function public.admin_remove_photo(p_photo uuid, p_reason text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_admin uuid := require_admin();
  v_ph profile_photos;
begin
  select * into v_ph from profile_photos where id = p_photo;
  if v_ph.id is null then
    raise exception 'Photo not found' using errcode = '22023';
  end if;
  perform set_config('after.privileged', 'on', true);
  update profile_photos set moderation_status = 'removed', is_primary = false where id = p_photo;
  perform set_config('after.privileged', 'off', true);
  insert into moderation_actions (user_id, admin_id, action, reason)
  values (v_ph.user_id, v_admin, 'photo_removed', p_reason);
  perform audit('remove_photo', 'photo', p_photo::text, jsonb_build_object('reason', p_reason));
  insert into notifications (user_id, type, data)
  values (v_ph.user_id, 'moderation', jsonb_build_object('photo_removed', true));
end;
$$;

create or replace function public.admin_list_ads(p_status text default 'pending_review', p_limit int default 50)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  perform require_admin();
  return coalesce((
    select jsonb_agg(row_to_json(x))
    from (
      select a.id, a.title, a.description, a.category, a.city, a.area, a.availability, a.intention,
             a.is_active, a.moderation_status, a.moderation_flags, a.created_at, a.expires_at,
             profile_card(a.user_id) as owner,
             (select count(*) from reports r
              where r.target_type = 'ad' and r.target_id = a.id and r.status in ('open','reviewing')) as open_reports
      from personal_ads a
      where (p_status is null or p_status = 'all' or a.moderation_status = p_status)
      order by a.created_at desc
      limit least(greatest(p_limit, 1), 200)
    ) x
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_set_ad_status(p_ad uuid, p_status text, p_reason text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_admin uuid := require_admin();
  v_ad personal_ads;
begin
  if p_status not in ('approved','removed','pending_review') then
    raise exception 'Unknown ad status' using errcode = '22023';
  end if;
  select * into v_ad from personal_ads where id = p_ad;
  if v_ad.id is null then
    raise exception 'Ad not found' using errcode = '22023';
  end if;
  perform set_config('after.privileged', 'on', true);
  update personal_ads
  set moderation_status = p_status,
      is_active = case when p_status = 'removed' then false else is_active end
  where id = p_ad;
  perform set_config('after.privileged', 'off', true);
  insert into moderation_actions (user_id, admin_id, action, reason)
  values (v_ad.user_id, v_admin, case when p_status = 'removed' then 'ad_removed' else 'ad_approved' end, p_reason);
  perform audit('set_ad_status', 'ad', p_ad::text, jsonb_build_object('status', p_status, 'reason', p_reason));
  if p_status = 'removed' then
    insert into notifications (user_id, type, data)
    values (v_ad.user_id, 'moderation', jsonb_build_object('ad_removed', v_ad.title));
  end if;
end;
$$;

create or replace function public.admin_list_verifications(p_status text default 'pending')
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  perform require_admin();
  return coalesce((
    select jsonb_agg(row_to_json(x))
    from (
      select v.id, v.kind, v.selfie_path, v.status, v.reviewer_note, v.created_at, v.reviewed_at,
             profile_card(v.user_id) as profile
      from verification_requests v
      where (p_status is null or p_status = 'all' or v.status = p_status)
      order by v.created_at asc
      limit 100
    ) x
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_review_verification(p_request uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_admin uuid := require_admin();
  v_v verification_requests;
begin
  select * into v_v from verification_requests where id = p_request and status = 'pending' for update;
  if v_v.id is null then
    raise exception 'Request not found or already reviewed' using errcode = '22023';
  end if;
  update verification_requests
  set status = case when p_approve then 'approved' else 'rejected' end,
      reviewer_id = v_admin, reviewer_note = p_note, reviewed_at = now()
  where id = p_request;
  if p_approve and v_v.kind = 'photo' then
    perform set_config('after.privileged', 'on', true);
    update profiles set is_verified = true where id = v_v.user_id;
    perform set_config('after.privileged', 'off', true);
  end if;
  insert into moderation_actions (user_id, admin_id, action, reason)
  values (v_v.user_id, v_admin, 'verification_reviewed',
          v_v.kind || ': ' || case when p_approve then 'approved' else 'rejected' end || coalesce(' — ' || p_note, ''));
  perform audit('review_verification', 'verification_request', p_request::text,
                jsonb_build_object('approved', p_approve, 'kind', v_v.kind));
  insert into notifications (user_id, type, data)
  values (v_v.user_id, 'verification', jsonb_build_object('approved', p_approve, 'kind', v_v.kind));
end;
$$;

create or replace function public.admin_audit_log(p_limit int default 100, p_before bigint default null)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  perform require_admin();
  return coalesce((
    select jsonb_agg(row_to_json(x))
    from (
      select l.id, l.action, l.target_type, l.target_id, l.details, l.created_at,
             (select display_name from profiles where id = l.admin_id) as admin_name
      from admin_audit_logs l
      where p_before is null or l.id < p_before
      order by l.id desc
      limit least(greatest(p_limit, 1), 200)
    ) x
  ), '[]'::jsonb);
end;
$$;
