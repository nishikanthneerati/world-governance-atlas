import type { AccountStatus, AdCategory, Gender, Intention, ProfileVisibility, ReportCategory } from "@/lib/constants";

/** The signed-in person's own row in `profiles`. */
export interface MyProfile {
  id: string;
  display_name: string | null;
  birth_date: string | null;
  gender: Gender | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  profession: string | null;
  education: string | null;
  bio: string | null;
  intentions: Intention[];
  is_verified: boolean;
  role: "user" | "moderator" | "admin";
  status: AccountStatus;
  age_confirmed_at: string | null;
  onboarding_step: number;
  onboarding_completed_at: string | null;
  last_active_at: string | null;
  created_at: string;
}

export interface UserSettings {
  user_id: string;
  profile_visibility: ProfileVisibility;
  show_last_active: boolean;
  show_distance: boolean;
  read_receipts: boolean;
  notify_likes: boolean;
  notify_matches: boolean;
  notify_messages: boolean;
  notify_ad_interest: boolean;
  analytics_opt_out: boolean;
}

export interface UserPreferences {
  user_id: string;
  min_age: number;
  max_age: number;
  genders: Gender[];
  max_distance_km: number | null;
  intentions: Intention[];
  city: string | null;
  interest_ids: number[];
}

export interface PhotoRow {
  id: string;
  user_id: string;
  storage_path: string;
  position: number;
  is_primary: boolean;
  is_private: boolean;
  moderation_status: "approved" | "removed";
  created_at: string;
}

export interface Interest {
  id: number;
  name: string;
  category: string;
}

export interface Prompt {
  id: number;
  text: string;
}

export interface ProfilePromptRow {
  id: string;
  prompt_id: number;
  answer: string;
  position: number;
}

/** Small card returned inside lists (matches, likes, conversations, ads, notifications). */
export interface ProfileCard {
  id: string;
  display_name: string | null;
  age: number | null;
  city: string | null;
  profession: string | null;
  is_verified: boolean;
  photo_path: string | null;
}

export interface ProfilePhoto {
  id: string;
  path: string;
  is_private: boolean;
}

export interface ProfilePromptView {
  id: string;
  prompt: string;
  answer: string;
}

export interface SharedAnswer {
  question_id: number;
  category: string;
  question: string;
  answer: string;
  starter: string;
}

/** What discover_feed() returns for each person. */
export interface DiscoverProfile {
  id: string;
  display_name: string | null;
  age: number | null;
  gender: Gender | null;
  city: string | null;
  profession: string | null;
  education: string | null;
  bio: string | null;
  intentions: Intention[];
  is_verified: boolean;
  active_recently: boolean | null;
  distance: string | null;
  photos: ProfilePhoto[];
  private_photo_count: number;
  prompts: ProfilePromptView[];
  interests: Array<{ id: number; name: string; shared: boolean }>;
  chemistry: Array<{ question_id: number; category: string; question: string; answer: string }>;
  shared_answers: SharedAnswer[];
  sort_ts?: string;
}

/** What get_profile() returns. */
export interface FullProfile extends DiscoverProfile {
  is_me: boolean;
  i_liked: boolean;
  they_liked_me: boolean;
  match_id: string | null;
  conversation_id: string | null;
  private_access: "owner" | "granted" | "requested" | "none";
  i_shared_private: boolean;
}

export interface LikeResult {
  matched: boolean;
  match_id?: string | null;
  conversation_id?: string | null;
  like_id?: string | null;
  already?: boolean;
}

export type LikeTargetType = "profile" | "photo" | "prompt" | "ad";

export interface ReceivedLike {
  like_id: string;
  created_at: string;
  target_type: LikeTargetType;
  comment: string | null;
  /** Prompt text, ad title, or photo path depending on target_type. */
  context: string | null;
  profile: ProfileCard;
}

export interface MatchItem {
  match_id: string;
  conversation_id: string | null;
  matched_at: string;
  has_messages: boolean;
  profile: ProfileCard;
}

export interface ConversationItem {
  conversation_id: string;
  match_id: string;
  sort_ts: string;
  last_message_at: string | null;
  profile: ProfileCard;
  last_message: {
    kind: MessageKind;
    body: string | null;
    deleted: boolean;
    sender_id: string;
    created_at: string;
  } | null;
  unread_count: number;
}

export interface ConversationDetail {
  conversation_id: string;
  match_id: string;
  profile: ProfileCard;
  can_send: boolean;
  read_receipts: boolean;
  other_last_read_at: string | null;
  i_shared_private: boolean;
  private_access: "granted" | "requested" | "declined" | "none";
}

export type MessageKind = "text" | "image" | "voice";

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  kind: MessageKind;
  body: string | null;
  media_path: string | null;
  media_duration_ms: number | null;
  created_at: string;
  deleted_at: string | null;
}

export interface PersonalAd {
  id: string;
  title: string;
  description: string;
  category: AdCategory;
  city: string;
  area: string | null;
  availability: string;
  min_age: number;
  max_age: number;
  intention: Intention;
  created_at: string;
  expires_at: string;
}

export interface BrowseAd extends PersonalAd {
  owner: ProfileCard;
  i_am_interested: boolean;
}

export interface MyAd extends PersonalAd {
  user_id: string;
  is_active: boolean;
  moderation_status: "approved" | "pending_review" | "removed";
  moderation_flags: string[];
  interest_count: number;
}

export interface ChemistryQuestion {
  id: number;
  category: string;
  question: string;
  options: string[];
  starter: string;
}

export interface ChemistryAnswer {
  question_id: number;
  option_index: number;
  show_on_profile: boolean;
}

export type NotificationType =
  | "like" | "match" | "message" | "ad_interest" | "photo_request" | "photo_granted"
  | "verification" | "moderation" | "system";

export interface NotificationItem {
  id: string;
  type: NotificationType;
  entity_id: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
  actor: ProfileCard | null;
}

export interface UnreadCounts {
  messages: number;
  notifications: number;
  likes: number;
}

export interface ReportTarget {
  userId: string;
  userName: string | null;
  type: "profile" | "photo" | "ad" | "message" | "conversation";
  id: string | null;
}

// ---- Admin ---------------------------------------------------------------------------------

export interface AdminMetrics {
  total_registrations: number;
  registrations_today: number;
  registrations_7d: number;
  registrations_30d: number;
  active_today: number;
  active_7d: number;
  active_30d: number;
  completed_profiles: number;
  verified_profiles: number;
  total_matches: number;
  active_matches: number;
  total_conversations: number;
  messages_sent: number;
  messages_7d: number;
  likes_sent: number;
  active_ads: number;
  ads_pending_review: number;
  reports_total: number;
  reports_open: number;
  verifications_pending: number;
  suspended_accounts: number;
  accounts_by_status: Record<string, number>;
  cities: Array<{ city: string; count: number }>;
  genders: Array<{ gender: string; count: number }>;
  registrations_by_day: Array<{ day: string; count: number }>;
}

export interface AdminAnalytics {
  days: number;
  totals: Record<string, number>;
  unique_users: Record<string, number>;
  by_day: Array<{ day: string; events: Record<string, number> }>;
}

export interface AdminUserRow {
  id: string;
  display_name: string | null;
  age: number | null;
  gender: string | null;
  city: string | null;
  status: AccountStatus;
  role: string;
  is_verified: boolean;
  created_at: string;
  last_active_at: string | null;
  completed: boolean;
  email: string | null;
  photo_path: string | null;
  open_reports: number;
}

export interface AdminUserDetail {
  profile: MyProfile & { updated_at: string };
  age: number | null;
  email: string | null;
  phone_on_file: boolean;
  email_confirmed: boolean;
  photos: PhotoRow[];
  prompts: Array<{ prompt: string; answer: string }>;
  ads: MyAd[];
  reports_against: Array<{
    id: string; category: ReportCategory; target_type: string; details: string | null; status: string; created_at: string;
  }>;
  reports_filed: number;
  moderation_history: Array<{
    action: string; from_status: string | null; to_status: string | null; reason: string | null; created_at: string; admin: string | null;
  }>;
  counts: { likes_sent: number; likes_received: number; matches: number; messages_sent: number; blocked_by: number };
}

export interface AdminReport {
  id: string;
  target_type: "profile" | "photo" | "ad" | "message" | "conversation";
  target_id: string | null;
  category: ReportCategory;
  details: string | null;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  resolution_note: string | null;
  created_at: string;
  resolved_at: string | null;
  reporter: ProfileCard | null;
  reported: (ProfileCard & { status: AccountStatus }) | null;
  open_against_user: number;
  context: Record<string, unknown> | null;
}

export interface AdminAd {
  id: string;
  title: string;
  description: string;
  category: AdCategory;
  city: string;
  area: string | null;
  availability: string;
  intention: Intention;
  is_active: boolean;
  moderation_status: "approved" | "pending_review" | "removed";
  moderation_flags: string[];
  created_at: string;
  expires_at: string;
  owner: ProfileCard;
  open_reports: number;
}

export interface AdminVerification {
  id: string;
  kind: "photo" | "age";
  selfie_path: string | null;
  status: "pending" | "approved" | "rejected";
  reviewer_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  profile: ProfileCard;
}

export interface AdminAuditEntry {
  id: number;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
  admin_name: string | null;
}
