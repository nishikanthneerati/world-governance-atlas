export const INTENTIONS = [
  { value: "casual", label: "Casual dating" },
  { value: "friendship", label: "Friendship" },
  { value: "companionship", label: "Companionship" },
  { value: "open_to_more", label: "Open to more" },
  { value: "long_term", label: "Long-term relationship" },
  { value: "open_minded", label: "Open-minded relationships" },
] as const;
export type Intention = (typeof INTENTIONS)[number]["value"];

export const GENDERS = [
  { value: "woman", label: "Woman", plural: "Women" },
  { value: "man", label: "Man", plural: "Men" },
  { value: "non_binary", label: "Non-binary", plural: "Non-binary people" },
  { value: "other", label: "Another identity", plural: "Other identities" },
] as const;
export type Gender = (typeof GENDERS)[number]["value"];

export const AD_CATEGORIES = [
  { value: "coffee", label: "Coffee" },
  { value: "drinks", label: "Drinks" },
  { value: "dinner", label: "Dinner" },
  { value: "explore_city", label: "Explore the city" },
  { value: "travel", label: "Travel" },
  { value: "culture", label: "Art and culture" },
  { value: "outdoors", label: "Outdoors" },
  { value: "conversation", label: "Good conversation" },
  { value: "companionship", label: "Companionship" },
  { value: "other", label: "Something else" },
] as const;
export type AdCategory = (typeof AD_CATEGORIES)[number]["value"];

export const AVAILABILITY_SUGGESTIONS = [
  "This weekend", "Weeknights", "Weekday lunchtimes", "Next week", "Flexible",
] as const;

export const REPORT_CATEGORIES = [
  { value: "fake_profile", label: "Fake profile", hint: "Stolen photos, a bot, or not who they say they are" },
  { value: "harassment", label: "Harassment", hint: "Abusive, hateful or unwanted persistent contact" },
  { value: "spam", label: "Spam", hint: "Selling something, scams or links" },
  { value: "impersonation", label: "Impersonation", hint: "Pretending to be me or someone I know" },
  { value: "inappropriate_content", label: "Inappropriate content", hint: "Explicit or offensive photos or text" },
  { value: "underage", label: "Underage user", hint: "I believe this person is under 18" },
  { value: "threats_extortion", label: "Threats or extortion", hint: "Threats, blackmail or demands for money" },
  { value: "other", label: "Something else", hint: "Tell us what happened" },
] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number]["value"];

export const CHEMISTRY_CATEGORIES = [
  { value: "personality", label: "Personality" },
  { value: "lifestyle", label: "Lifestyle" },
  { value: "communication", label: "Communication" },
  { value: "humour", label: "Humour" },
  { value: "interests", label: "Interests" },
  { value: "dating_preferences", label: "Dating preferences" },
  { value: "weekend", label: "Weekends" },
  { value: "travel", label: "Travel" },
  { value: "food", label: "Food" },
] as const;

export const ACCOUNT_STATUSES = [
  { value: "active", label: "Active" },
  { value: "under_review", label: "Under review" },
  { value: "restricted", label: "Restricted" },
  { value: "suspended", label: "Suspended" },
  { value: "banned", label: "Banned" },
] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number]["value"];

export const VISIBILITY_OPTIONS = [
  { value: "everyone", label: "Visible", hint: "Shown in Discover to people who fit your preferences." },
  { value: "liked_only", label: "Incognito", hint: "Hidden from Discover. Only people you like can see your profile." },
  { value: "hidden", label: "Paused", hint: "Hidden from everyone except your existing matches." },
] as const;
export type ProfileVisibility = (typeof VISIBILITY_OPTIONS)[number]["value"];

export const PHOTO_LIMITS = { maxPublic: 6, maxPrivate: 6, maxBytes: 8 * 1024 * 1024, maxEdge: 1600 };
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const CHAT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const VOICE_MAX_MS = 120_000;

export function labelFor<T extends { value: string; label: string }>(list: readonly T[], value: string | null | undefined): string {
  return list.find((i) => i.value === value)?.label ?? (value ?? "");
}
