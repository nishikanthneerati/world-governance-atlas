"use client";

import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/utils";
import type { Gender, Intention } from "@/lib/constants";
import type { Interest, MyProfile, PhotoRow, UserPreferences } from "@/lib/types";

/** Throw a readable Error if a Supabase call failed. */
export function ensureOk(result: { error: { message: string } | null }): void {
  if (result.error) throw new Error(errorMessage(result.error));
}

export type ProfilePatch = Partial<
  Pick<
    MyProfile,
    | "display_name" | "birth_date" | "gender" | "city" | "lat" | "lng"
    | "profession" | "education" | "bio" | "intentions" | "onboarding_step"
  >
>;

/** Update the signed-in person's own profile row. */
export async function updateProfile(userId: string, patch: ProfilePatch): Promise<void> {
  ensureOk(await supabaseBrowser().from("profiles").update(patch).eq("id", userId));
}

export async function loadPhotos(userId: string): Promise<PhotoRow[]> {
  const res = await supabaseBrowser()
    .from("profile_photos")
    .select("id, user_id, storage_path, position, is_primary, is_private, moderation_status, created_at")
    .eq("user_id", userId)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  ensureOk(res);
  return (res.data ?? []) as PhotoRow[];
}

export async function loadInterestCatalog(): Promise<Interest[]> {
  const res = await supabaseBrowser().from("interests").select("id, name, category").order("category").order("name");
  ensureOk(res);
  return (res.data ?? []) as Interest[];
}

export async function loadMyInterestIds(userId: string): Promise<number[]> {
  const res = await supabaseBrowser().from("user_interests").select("interest_id").eq("user_id", userId);
  ensureOk(res);
  return ((res.data ?? []) as Array<{ interest_id: number }>).map((r) => r.interest_id);
}

/** Write the difference between what is stored and what is now selected. */
export async function saveMyInterests(userId: string, previous: number[], next: number[]): Promise<void> {
  const supabase = supabaseBrowser();
  const removed = previous.filter((id) => !next.includes(id));
  const added = next.filter((id) => !previous.includes(id));
  if (removed.length) {
    ensureOk(await supabase.from("user_interests").delete().eq("user_id", userId).in("interest_id", removed));
  }
  if (added.length) {
    ensureOk(await supabase.from("user_interests").insert(added.map((interest_id) => ({ user_id: userId, interest_id }))));
  }
}

// ---- Discovery preferences --------------------------------------------------------------------

export interface PrefsDraft {
  min_age: string;
  max_age: string;
  genders: Gender[];
  max_distance_km: number | null;
  intentions: Intention[];
  city: string;
  interest_ids: number[];
}

export const DEFAULT_PREFS: PrefsDraft = {
  min_age: "18", max_age: "99", genders: [], max_distance_km: null, intentions: [], city: "", interest_ids: [],
};

export async function loadPreferences(userId: string): Promise<PrefsDraft> {
  const res = await supabaseBrowser().from("user_preferences").select("*").eq("user_id", userId).maybeSingle();
  ensureOk(res);
  const row = res.data as UserPreferences | null;
  if (!row) return DEFAULT_PREFS;
  return {
    min_age: String(row.min_age),
    max_age: String(row.max_age),
    genders: row.genders ?? [],
    max_distance_km: row.max_distance_km,
    intentions: row.intentions ?? [],
    city: row.city ?? "",
    interest_ids: row.interest_ids ?? [],
  };
}

export function validatePrefs(draft: PrefsDraft): string | null {
  const min = Number(draft.min_age);
  const max = Number(draft.max_age);
  if (!Number.isInteger(min) || !Number.isInteger(max)) return "Enter ages as whole numbers.";
  if (min < 18) return "The youngest age you can choose is 18.";
  if (max > 120) return "Choose an oldest age of 120 or under.";
  if (min > max) return "The youngest age cannot be higher than the oldest age.";
  return null;
}

export async function savePreferences(userId: string, draft: PrefsDraft): Promise<void> {
  const problem = validatePrefs(draft);
  if (problem) throw new Error(problem);
  ensureOk(
    await supabaseBrowser()
      .from("user_preferences")
      .update({
        min_age: Number(draft.min_age),
        max_age: Number(draft.max_age),
        genders: draft.genders,
        max_distance_km: draft.max_distance_km,
        intentions: draft.intentions,
        city: draft.city.trim() || null,
        interest_ids: draft.interest_ids,
      })
      .eq("user_id", userId),
  );
}

/** Returns a message if the date is missing, implausible, or under 18. */
export function birthDateProblem(iso: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "Enter your date of birth.";
  const date = new Date(iso + "T00:00:00");
  if (Number.isNaN(date.getTime()) || date.getFullYear() < 1900 || date.getTime() > Date.now()) {
    return "Enter a valid date of birth.";
  }
  const now = new Date();
  let age = now.getFullYear() - date.getFullYear();
  const m = now.getMonth() - date.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < date.getDate())) age -= 1;
  if (age < 18) return "AFTER is for adults aged 18 and over. You cannot continue.";
  return null;
}

/** Latest date of birth that is still 18 today, as yyyy-mm-dd, for the date input's `max`. */
export function latestAdultBirthDate(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 18);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
