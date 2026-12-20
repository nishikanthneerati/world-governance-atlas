import type { MyAd } from "@/lib/types";

const DAY_MS = 86_400_000;

export const AD_PAGE_SIZE = 20;
export const AD_DURATIONS = [7, 14, 30] as const;
export type AdDuration = (typeof AD_DURATIONS)[number];

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isoDaysFromNow(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

export function hasExpired(iso: string): boolean {
  return new Date(iso).getTime() <= Date.now();
}

/** "Ends today", "Ends tomorrow", "Ends in 5 days" (or "Ended ..." once past). */
export function endsLabel(iso: string): string {
  const left = new Date(iso).getTime() - Date.now();
  if (left <= 0) return "Ended";
  const days = Math.floor(left / DAY_MS);
  if (days < 1) return "Ends today";
  if (days === 1) return "Ends tomorrow";
  return `Ends in ${days} days`;
}

export function ageRangeLabel(min: number, max: number): string {
  if (min <= 18 && max >= 99) return "Any age";
  if (max >= 99) return `${min} and over`;
  if (min === max) return `${min}`;
  return `${min} to ${max}`;
}

export type AdStatus = "live" | "paused" | "expired" | "pending" | "removed";

export function adStatus(ad: Pick<MyAd, "moderation_status" | "expires_at" | "is_active">): AdStatus {
  if (ad.moderation_status === "removed") return "removed";
  if (hasExpired(ad.expires_at)) return "expired";
  if (ad.moderation_status === "pending_review") return "pending";
  return ad.is_active ? "live" : "paused";
}

const REVIEW_PATTERNS: RegExp[] = [
  /(https?:\/\/|www\.)/i,
  /\b[a-z0-9-]+\.(com|net|org|io|me|co|app|ly|xyz)\b/i,
  /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i,
  /\+?\d[\d\s().-]{8,}\d/,
  /\b(telegram|whatsapp|snapchat|instagram|onlyfans|cashapp|venmo|paypal|crypto|gift card|rates?|per hour|donation|add me on)\b/i,
];

/**
 * A courtesy check before sending. The database screens every ad again and is the authority;
 * this only lets someone fix their text before it is held.
 */
export function mayBeHeldForReview(text: string): boolean {
  return REVIEW_PATTERNS.some((re) => re.test(text));
}
