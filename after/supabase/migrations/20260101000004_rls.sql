-- AFTER — Row Level Security and privileges
-- Default-deny: every table has RLS enabled, client roles get only the column-level
-- privileges listed here, and only the functions listed here are callable.

-- ---------------------------------------------------------------------------
-- Start from nothing
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Own-row tables
-- ---------------------------------------------------------------------------
-- profiles: you can read your own row only. Other people are read through get_profile()
-- and discover_feed(), which decide what is visible.
grant select on public.profiles to authenticated;
grant update (display_name, birth_date, gender, city, lat, lng, profession, education, bio, intentions, onboarding_step)
  on public.profiles to authenticated;
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

grant select on public.user_settings to authenticated;
grant update (profile_visibility, show_last_active, show_distance, read_receipts, notify_likes, notify_matches,
              notify_messages, notify_ad_interest, analytics_opt_out)
  on public.user_settings to authenticated;
create policy user_settings_select_own on public.user_settings for select to authenticated
  using (user_id = auth.uid());
create policy user_settings_update_own on public.user_settings for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select on public.user_preferences to authenticated;
grant update (min_age, max_age, genders, max_distance_km, intentions, city, interest_ids)
  on public.user_preferences to authenticated;
create policy user_preferences_select_own on public.user_preferences for select to authenticated
  using (user_id = auth.uid());
create policy user_preferences_update_own on public.user_preferences for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- user_private: no grants, no policies. Only definer functions and the service role touch it.

grant select, delete on public.profile_photos to authenticated;
grant insert (user_id, storage_path, position, is_private) on public.profile_photos to authenticated;
grant update (position, is_private) on public.profile_photos to authenticated;
create policy profile_photos_select_own on public.profile_photos for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy profile_photos_insert_own on public.profile_photos for insert to authenticated
  with check (user_id = auth.uid());
create policy profile_photos_update_own on public.profile_photos for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy profile_photos_delete_own on public.profile_photos for delete to authenticated
  using (user_id = auth.uid());

grant select on public.private_photo_permissions to authenticated;
create policy private_photo_permissions_select on public.private_photo_permissions for select to authenticated
  using (owner_id = auth.uid() or viewer_id = auth.uid());

grant select, insert, delete on public.user_interests to authenticated;
create policy user_interests_own on public.user_interests for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, delete on public.profile_prompts to authenticated;
grant insert (user_id, prompt_id, answer, position) on public.profile_prompts to authenticated;
grant update (prompt_id, answer, position) on public.profile_prompts to authenticated;
create policy profile_prompts_own on public.profile_prompts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, delete on public.chemistry_answers to authenticated;
grant insert (user_id, question_id, option_index, show_on_profile) on public.chemistry_answers to authenticated;
grant update (option_index, show_on_profile) on public.chemistry_answers to authenticated;
create policy chemistry_answers_own on public.chemistry_answers for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Reference data (read-only)
-- ---------------------------------------------------------------------------
grant select on public.interests, public.prompts, public.chemistry_questions to authenticated;
create policy interests_read on public.interests for select to authenticated using (true);
create policy prompts_read on public.prompts for select to authenticated using (true);
create policy chemistry_questions_read on public.chemistry_questions for select to authenticated using (true);
-- moderation_terms: no client access.

-- ---------------------------------------------------------------------------
-- Personal Ads (other people's ads are read through browse_ads())
-- ---------------------------------------------------------------------------
grant select, delete on public.personal_ads to authenticated;
grant insert (user_id, title, description, category, city, area, availability, min_age, max_age, intention, is_active, expires_at)
  on public.personal_ads to authenticated;
grant update (title, description, category, city, area, availability, min_age, max_age, intention, is_active, expires_at)
  on public.personal_ads to authenticated;
create policy personal_ads_select_own on public.personal_ads for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy personal_ads_insert_own on public.personal_ads for insert to authenticated
  with check (user_id = auth.uid());
create policy personal_ads_update_own on public.personal_ads for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy personal_ads_delete_own on public.personal_ads for delete to authenticated
  using (user_id = auth.uid());

grant select on public.ad_interests to authenticated;
create policy ad_interests_select_own on public.ad_interests for select to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Likes, passes, matches: read your own; all writes go through functions
-- ---------------------------------------------------------------------------
grant select on public.likes, public.passes, public.matches to authenticated;
create policy likes_select_sent on public.likes for select to authenticated
  using (liker_id = auth.uid());
create policy passes_select_own on public.passes for select to authenticated
  using (passer_id = auth.uid());
create policy matches_select_own on public.matches for select to authenticated
  using (auth.uid() in (user_a, user_b));

-- conversations: no direct client access (my_conversations / conversation_detail).

-- messages: participants of an active match can read; inserts are checked here and again in a trigger.
grant select on public.messages to authenticated;
grant insert (conversation_id, sender_id, kind, body, media_path, media_duration_ms) on public.messages to authenticated;
create policy messages_select_participant on public.messages for select to authenticated
  using (public.is_conversation_participant(conversation_id));
create policy messages_insert_sender on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.can_send_message(conversation_id));

-- ---------------------------------------------------------------------------
-- Safety
-- ---------------------------------------------------------------------------
grant select on public.blocks to authenticated;
create policy blocks_select_own on public.blocks for select to authenticated
  using (blocker_id = auth.uid());

grant select (id, user_id, kind, label, created_at), delete on public.blocked_contacts to authenticated;
create policy blocked_contacts_select_own on public.blocked_contacts for select to authenticated
  using (user_id = auth.uid());
create policy blocked_contacts_delete_own on public.blocked_contacts for delete to authenticated
  using (user_id = auth.uid());

grant select on public.reports to authenticated;
create policy reports_select_own on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin());

grant select on public.verification_requests to authenticated;
create policy verification_requests_select_own on public.verification_requests for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

grant select on public.moderation_actions, public.admin_audit_logs to authenticated;
create policy moderation_actions_admin on public.moderation_actions for select to authenticated
  using (public.is_admin());
create policy admin_audit_logs_admin on public.admin_audit_logs for select to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Notifications and push
-- ---------------------------------------------------------------------------
grant select, delete on public.notifications to authenticated;
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_delete_own on public.notifications for delete to authenticated
  using (user_id = auth.uid());

grant select, delete on public.push_subscriptions to authenticated;
grant insert (user_id, endpoint, p256dh, auth, user_agent) on public.push_subscriptions to authenticated;
create policy push_subscriptions_own on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- analytics_events: written by track_event(), read by admin_analytics(). No direct access.

-- ---------------------------------------------------------------------------
-- Callable functions (everything else stays internal)
-- ---------------------------------------------------------------------------
-- Used inside policies, so the querying role must be able to execute them.
grant execute on function public.is_admin(uuid) to authenticated;
grant execute on function public.is_conversation_participant(uuid, uuid) to authenticated;
grant execute on function public.can_send_message(uuid, uuid) to authenticated;
grant execute on function public.can_view_photo(text) to authenticated;
grant execute on function public.age_of(date) to authenticated;

grant execute on function public.track_event(text, jsonb) to anon, authenticated;

grant execute on function
  public.confirm_age(),
  public.complete_onboarding(),
  public.touch_last_active(),
  public.set_primary_photo(uuid),
  public.reorder_photos(uuid[]),
  public.discover_feed(int, timestamptz, uuid),
  public.get_profile(uuid),
  public.like_profile(uuid, text, uuid, text),
  public.pass_profile(uuid),
  public.unmatch(uuid),
  public.block_user(uuid),
  public.unblock_user(uuid),
  public.my_blocks(),
  public.add_blocked_contact(text),
  public.my_matches(),
  public.likes_received(),
  public.request_private_photos(uuid),
  public.set_private_photo_access(uuid, boolean),
  public.delete_message(uuid),
  public.mark_conversation_read(uuid),
  public.my_conversations(),
  public.conversation_detail(uuid),
  public.unread_counts(),
  public.browse_ads(text, text, text, int, timestamptz),
  public.my_ads(),
  public.express_ad_interest(uuid, text),
  public.submit_report(uuid, text, uuid, text, text),
  public.request_verification(text, text),
  public.my_notifications(int, timestamptz),
  public.mark_notifications_read(uuid[]),
  public.export_my_data(),
  public.admin_metrics(),
  public.admin_analytics(int),
  public.admin_search_users(text, text, int, int),
  public.admin_get_user(uuid),
  public.admin_set_user_status(uuid, text, text),
  public.admin_list_reports(text, int),
  public.admin_resolve_report(uuid, text, text),
  public.admin_remove_photo(uuid, text),
  public.admin_list_ads(text, int),
  public.admin_set_ad_status(uuid, text, text),
  public.admin_list_verifications(text),
  public.admin_review_verification(uuid, boolean, text),
  public.admin_audit_log(int, bigint)
to authenticated;
