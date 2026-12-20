import type { UserPreferences } from "@/lib/types";

export const MIN_AGE = 18;
export const MAX_AGE = 99;
export const DISTANCE_OPTIONS = [10, 25, 50, 100, 250] as const;

export type FilterValues = Omit<UserPreferences, "user_id">;

export const DEFAULT_FILTERS: FilterValues = {
  min_age: MIN_AGE,
  max_age: MAX_AGE,
  genders: [],
  max_distance_km: null,
  intentions: [],
  city: null,
  interest_ids: [],
};

/** How many kinds of filter are narrowing the feed. */
export function activeFilterCount(p: FilterValues | null | undefined): number {
  if (!p) return 0;
  return [
    p.min_age > MIN_AGE || p.max_age < MAX_AGE,
    p.genders.length > 0,
    p.max_distance_km !== null,
    p.intentions.length > 0,
    Boolean(p.city),
    p.interest_ids.length > 0,
  ].filter(Boolean).length;
}
