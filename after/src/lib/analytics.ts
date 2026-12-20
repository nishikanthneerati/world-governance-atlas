"use client";

import { env } from "@/lib/env";
import { supabaseBrowser } from "@/lib/supabase/client";

/**
 * Product events. Each call writes a first-party row (through the allow-listed track_event()
 * function) and, if a PostHog key is configured, forwards the same event name.
 *
 * Privacy rules enforced here and again in SQL:
 * - only the event names below, only a few short non-identifying properties;
 * - never message text, names, emails, phone numbers, photos or coordinates;
 * - PostHog autocapture, session recording and person profiles for anonymous visitors are off.
 */
export type AnalyticsEvent =
  | "registration_started" | "registration_completed" | "profile_completed" | "first_discovery_session"
  | "like_sent" | "match_created" | "first_message_sent" | "conversation_continued"
  | "personal_ad_published" | "personal_ad_interest" | "user_returned" | "account_deleted" | "pwa_installed";

type Props = Partial<Record<"method" | "category" | "target_type" | "source" | "step", string | number | boolean>>;

// Recorded inside the database functions themselves, so the browser only forwards them to PostHog.
const SERVER_RECORDED: AnalyticsEvent[] = [
  "profile_completed", "match_created", "first_message_sent", "conversation_continued",
  "personal_ad_interest", "user_returned",
];

type PostHog = typeof import("posthog-js").default;
let posthog: PostHog | null = null;
let posthogLoading: Promise<PostHog | null> | null = null;
let optedOut = false;

function loadPostHog(): Promise<PostHog | null> {
  if (!env.posthogKey || typeof window === "undefined") return Promise.resolve(null);
  if (posthog) return Promise.resolve(posthog);
  if (!posthogLoading) {
    posthogLoading = import("posthog-js")
      .then(({ default: ph }) => {
        ph.init(env.posthogKey, {
          api_host: env.posthogHost,
          autocapture: false,
          capture_pageview: false,
          capture_pageleave: false,
          disable_session_recording: true,
          disable_surveys: true,
          person_profiles: "identified_only",
          persistence: "localStorage",
          respect_dnt: true,
          ip: false,
          sanitize_properties: (properties) => {
            // Drop URLs: paths contain profile and conversation ids.
            for (const k of ["$current_url", "$pathname", "$referrer", "$initial_referrer", "$host"]) {
              delete properties[k];
            }
            return properties;
          },
        });
        posthog = ph;
        return ph;
      })
      .catch(() => null);
  }
  return posthogLoading;
}

export function setAnalyticsOptOut(value: boolean): void {
  optedOut = value;
  if (posthog) {
    if (value) posthog.opt_out_capturing();
    else posthog.opt_in_capturing();
  }
}

/** Tie PostHog events to the opaque account id. No traits are sent. */
export function identifyForAnalytics(userId: string | null): void {
  if (optedOut) return;
  void loadPostHog().then((ph) => {
    if (!ph) return;
    if (userId) ph.identify(userId);
    else ph.reset();
  });
}

export function track(event: AnalyticsEvent, props: Props = {}): void {
  if (optedOut || typeof window === "undefined") return;
  if (!SERVER_RECORDED.includes(event)) {
    void supabaseBrowser()
      .rpc("track_event", { p_event: event, p_props: props })
      .then(() => undefined, () => undefined);
  }
  void loadPostHog().then((ph) => ph?.capture(event, props));
}

/** Fire an event at most once per browser (for "first ..." milestones). */
export function trackOnce(event: AnalyticsEvent, props: Props = {}): void {
  try {
    const key = `after:evt:${event}`;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
  } catch {
    // Storage unavailable: still record the event.
  }
  track(event, props);
}
