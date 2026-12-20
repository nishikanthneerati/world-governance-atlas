-- AFTER — core schema
-- Tables, constraints, indexes and housekeeping triggers.
-- Access rules live in 20260101000003_rls.sql; business logic in 20260101000002_functions.sql.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.age_of(d date)
returns int
language sql
stable
as $$
  select extract(year from age(current_date, d))::int;
$$;

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------
create table public.interests (
  id serial primary key,
  name text not null unique,
  category text not null
);

create table public.prompts (
  id serial primary key,
  text text not null unique,
  active boolean not null default true
);

create table public.chemistry_questions (
  id serial primary key,
  category text not null check (category in (
    'personality','lifestyle','communication','humour','interests',
    'dating_preferences','weekend','travel','food')),
  question text not null unique,
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  -- Conversation starter shown when two people picked the same option. {answer} is replaced.
  starter text not null,
  active boolean not null default true
);

create table public.moderation_terms (
  term text primary key,
  category text not null check (category in ('solicitation','illegal','harassment','spam'))
);

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 40),
  birth_date date,
  gender text check (gender in ('woman','man','non_binary','other')),
  city text check (char_length(city) <= 80),
  -- City-level coordinates only, rounded to 0.1 degrees (~11 km). Never returned to other users.
  lat numeric(4,1) check (lat between -90 and 90),
  lng numeric(4,1) check (lng between -180 and 180),
  profession text check (char_length(profession) <= 80),
  education text check (char_length(education) <= 80),
  bio text check (char_length(bio) <= 600),
  intentions text[] not null default '{}' check (
    intentions <@ array['casual','friendship','companionship','open_to_more','long_term','open_minded']::text[]),
  is_verified boolean not null default false,
  role text not null default 'user' check (role in ('user','moderator','admin')),
  status text not null default 'active' check (status in ('active','under_review','restricted','suspended','banned')),
  age_confirmed_at timestamptz,
  onboarding_step smallint not null default 1 check (onboarding_step between 1 and 6),
  onboarding_completed_at timestamptz,
  last_active_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_discovery_idx on public.profiles (last_active_at desc nulls last, id)
  where status = 'active' and onboarding_completed_at is not null;
create index profiles_city_idx on public.profiles (lower(city));
create index profiles_created_idx on public.profiles (created_at);
create index profiles_status_idx on public.profiles (status) where status <> 'active';
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Hashes used only for contact blocking. No client role can read this table.
create table public.user_private (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  email_hash text,
  phone_hash text
);
create index user_private_email_idx on public.user_private (email_hash);
create index user_private_phone_idx on public.user_private (phone_hash);

create table public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- everyone: shown in Discover. liked_only: incognito, only people you like can see you.
  -- hidden: only existing matches can see you.
  profile_visibility text not null default 'everyone' check (profile_visibility in ('everyone','liked_only','hidden')),
  show_last_active boolean not null default true,
  show_distance boolean not null default true,
  read_receipts boolean not null default true,
  notify_likes boolean not null default true,
  notify_matches boolean not null default true,
  notify_messages boolean not null default true,
  notify_ad_interest boolean not null default true,
  analytics_opt_out boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger user_settings_updated_at before update on public.user_settings
  for each row execute function public.set_updated_at();

create table public.user_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  min_age smallint not null default 18 check (min_age >= 18),
  max_age smallint not null default 99 check (max_age <= 120),
  genders text[] not null default '{}' check (genders <@ array['woman','man','non_binary','other']::text[]),
  max_distance_km int check (max_distance_km between 1 and 20000),
  intentions text[] not null default '{}' check (
    intentions <@ array['casual','friendship','companionship','open_to_more','long_term','open_minded']::text[]),
  city text check (char_length(city) <= 80),
  interest_ids int[] not null default '{}',
  updated_at timestamptz not null default now(),
  check (min_age <= max_age)
);
create trigger user_preferences_updated_at before update on public.user_preferences
  for each row execute function public.set_updated_at();

create table public.profile_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  storage_path text not null unique,
  position smallint not null default 0,
  is_primary boolean not null default false,
  is_private boolean not null default false,
  moderation_status text not null default 'approved' check (moderation_status in ('approved','removed')),
  created_at timestamptz not null default now(),
  check (not (is_primary and is_private))
);
create index profile_photos_user_idx on public.profile_photos (user_id, is_private, position);
create unique index profile_photos_one_primary on public.profile_photos (user_id) where is_primary;

create table public.private_photo_permissions (
  owner_id uuid not null references public.profiles (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'requested' check (status in ('requested','granted','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, viewer_id),
  check (owner_id <> viewer_id)
);
create index private_photo_permissions_viewer_idx on public.private_photo_permissions (viewer_id);
create trigger private_photo_permissions_updated_at before update on public.private_photo_permissions
  for each row execute function public.set_updated_at();

create table public.user_interests (
  user_id uuid not null references public.profiles (id) on delete cascade,
  interest_id int not null references public.interests (id) on delete cascade,
  primary key (user_id, interest_id)
);
create index user_interests_interest_idx on public.user_interests (interest_id);

create table public.profile_prompts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  prompt_id int not null references public.prompts (id) on delete restrict,
  answer text not null check (char_length(answer) between 1 and 300),
  position smallint not null check (position between 1 and 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, position),
  unique (user_id, prompt_id)
);
create trigger profile_prompts_updated_at before update on public.profile_prompts
  for each row execute function public.set_updated_at();

create table public.chemistry_answers (
  user_id uuid not null references public.profiles (id) on delete cascade,
  question_id int not null references public.chemistry_questions (id) on delete cascade,
  option_index smallint not null check (option_index >= 0),
  show_on_profile boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index chemistry_answers_question_idx on public.chemistry_answers (question_id, option_index);
create trigger chemistry_answers_updated_at before update on public.chemistry_answers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Interest, matching, conversation
-- ---------------------------------------------------------------------------
create table public.personal_ads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 80),
  description text not null check (char_length(description) between 10 and 600),
  category text not null check (category in (
    'coffee','drinks','dinner','explore_city','travel','culture','outdoors','conversation','companionship','other')),
  city text not null check (char_length(city) between 1 and 80),
  -- Neighbourhood-level text at most. Never an address.
  area text check (char_length(area) <= 60),
  availability text not null check (char_length(availability) between 1 and 80),
  min_age smallint not null default 18 check (min_age >= 18),
  max_age smallint not null default 99 check (max_age <= 120),
  intention text not null check (intention in ('casual','friendship','companionship','open_to_more','long_term','open_minded')),
  is_active boolean not null default true,
  moderation_status text not null default 'approved' check (moderation_status in ('approved','pending_review','removed')),
  moderation_flags text[] not null default '{}',
  expires_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (min_age <= max_age)
);
create index personal_ads_browse_idx on public.personal_ads (created_at desc)
  where is_active and moderation_status = 'approved';
create index personal_ads_user_idx on public.personal_ads (user_id);
create index personal_ads_city_idx on public.personal_ads (lower(city));
create trigger personal_ads_updated_at before update on public.personal_ads
  for each row execute function public.set_updated_at();

create table public.likes (
  id uuid primary key default gen_random_uuid(),
  liker_id uuid not null references public.profiles (id) on delete cascade,
  liked_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null default 'profile' check (target_type in ('profile','photo','prompt','ad')),
  target_id uuid,
  comment text check (char_length(comment) <= 300),
  created_at timestamptz not null default now(),
  unique (liker_id, liked_id),
  check (liker_id <> liked_id)
);
create index likes_liked_idx on public.likes (liked_id, created_at desc);

create table public.passes (
  passer_id uuid not null references public.profiles (id) on delete cascade,
  passed_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (passer_id, passed_id),
  check (passer_id <> passed_id)
);

create table public.ad_interests (
  id uuid primary key default gen_random_uuid(),
  ad_id uuid not null references public.personal_ads (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (ad_id, user_id)
);
create index ad_interests_user_idx on public.ad_interests (user_id);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  -- Ordered pair: user_a < user_b, so a pair can only ever have one row.
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'active' check (status in ('active','unmatched')),
  ended_by uuid references public.profiles (id) on delete set null,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_a, user_b),
  check (user_a < user_b)
);
create index matches_user_b_idx on public.matches (user_b);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.matches (id) on delete cascade,
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  last_message_at timestamptz,
  a_last_read_at timestamptz,
  b_last_read_at timestamptz,
  created_at timestamptz not null default now()
);
create index conversations_user_a_idx on public.conversations (user_a, last_message_at desc nulls last);
create index conversations_user_b_idx on public.conversations (user_b, last_message_at desc nulls last);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'text' check (kind in ('text','image','voice')),
  body text check (char_length(body) <= 2000),
  media_path text,
  media_duration_ms int check (media_duration_ms between 0 and 300000),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (
    deleted_at is not null
    or (kind = 'text' and body is not null and char_length(btrim(body)) > 0)
    or (kind <> 'text' and media_path is not null)
  )
);
create index messages_conversation_idx on public.messages (conversation_id, created_at desc);
create index messages_sender_idx on public.messages (sender_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Safety
-- ---------------------------------------------------------------------------
create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

create table public.blocked_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('email','phone')),
  contact_hash text not null,
  -- Masked version for the owner's own list, e.g. "j•••@example.com".
  label text not null,
  created_at timestamptz not null default now(),
  unique (user_id, contact_hash)
);
create index blocked_contacts_hash_idx on public.blocked_contacts (contact_hash);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  reported_user_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('profile','photo','ad','message','conversation')),
  target_id uuid,
  category text not null check (category in (
    'fake_profile','harassment','spam','impersonation','inappropriate_content',
    'underage','threats_extortion','other')),
  details text check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  resolution_note text,
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index reports_status_idx on public.reports (status, created_at desc);
create index reports_reported_idx on public.reports (reported_user_id);
create unique index reports_one_open_per_target on public.reports
  (reporter_id, target_type, coalesce(target_id, reported_user_id))
  where status in ('open','reviewing');

create table public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'photo' check (kind in ('photo','age')),
  selfie_path text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewer_id uuid references public.profiles (id) on delete set null,
  reviewer_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create unique index verification_one_pending on public.verification_requests (user_id, kind) where status = 'pending';
create index verification_status_idx on public.verification_requests (status, created_at);

create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  admin_id uuid references public.profiles (id) on delete set null,
  action text not null check (action in (
    'status_change','photo_removed','ad_removed','ad_approved','report_resolved','verification_reviewed','auto_flag')),
  from_status text,
  to_status text,
  reason text,
  report_id uuid references public.reports (id) on delete set null,
  created_at timestamptz not null default now()
);
create index moderation_actions_user_idx on public.moderation_actions (user_id, created_at desc);

create table public.admin_audit_logs (
  id bigint generated always as identity primary key,
  admin_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index admin_audit_logs_created_idx on public.admin_audit_logs (created_at desc);

-- ---------------------------------------------------------------------------
-- Notifications, push, analytics
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in (
    'like','match','message','ad_interest','photo_request','photo_granted','verification','moderation','system')),
  actor_id uuid references public.profiles (id) on delete cascade,
  entity_id uuid,
  data jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- First-party product analytics. Event names are allow-listed in track_event().
-- No message text, contact details or coordinates are ever written here.
create table public.analytics_events (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  event text not null,
  props jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index analytics_events_event_idx on public.analytics_events (event, created_at desc);
create index analytics_events_created_idx on public.analytics_events (created_at desc);
