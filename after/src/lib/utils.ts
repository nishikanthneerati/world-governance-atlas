import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Turn anything thrown or returned by Supabase into a sentence a person can act on. */
export function errorMessage(error: unknown, fallback = "Something went wrong. Try again."): string {
  if (!error) return fallback;
  const raw =
    typeof error === "string"
      ? error
      : typeof error === "object" && error !== null && "message" in error
        ? String((error as { message: unknown }).message)
        : "";
  if (!raw) return fallback;
  if (/failed to fetch|networkerror|load failed/i.test(raw)) {
    return "You appear to be offline. Check your connection and try again.";
  }
  if (/invalid login credentials/i.test(raw)) return "That email and password do not match.";
  if (/email not confirmed/i.test(raw)) return "Confirm your email first. Check your inbox for the link.";
  if (/user already registered/i.test(raw)) return "An account with that email already exists. Sign in instead.";
  if (/rate limit|too many requests/i.test(raw)) return "Too many attempts. Wait a minute and try again.";
  if (/row-level security|permission denied/i.test(raw)) return "You do not have access to do that.";
  if (/jwt|not authenticated|sign in to continue/i.test(raw)) return "Your session has ended. Sign in again.";
  return raw;
}

export function initials(name: string | null | undefined): string {
  const n = (name ?? "").trim();
  return n ? n[0]!.toUpperCase() : "?";
}

export function ageFromBirthDate(isoDate: string): number {
  const dob = new Date(isoDate + "T00:00:00");
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age;
}

const rtf = typeof Intl !== "undefined" ? new Intl.RelativeTimeFormat("en", { numeric: "auto" }) : null;

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "";
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return "just now";
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["minute", 60], ["hour", 3600], ["day", 86400], ["week", 604800], ["month", 2629800], ["year", 31557600],
  ];
  let unit: Intl.RelativeTimeFormatUnit = "minute";
  let size = 60;
  for (const [u, s] of units) {
    if (abs >= s) { unit = u; size = s; }
  }
  return rtf ? rtf.format(Math.round(diff / size), unit) : new Date(iso).toLocaleDateString();
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}

/** Only allow same-site relative redirects. */
export function safeNext(next: string | null | undefined, fallback = "/discover"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}
