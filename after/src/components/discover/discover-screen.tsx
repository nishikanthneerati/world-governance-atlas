"use client";

import * as React from "react";
import Link from "next/link";
import { Compass, EyeOff, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { trackOnce } from "@/lib/analytics";
import { useMe } from "@/components/app/auth-provider";
import { useUnread } from "@/components/app/app-shell";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { PersonMenu } from "@/components/app/safety";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/ui/feedback";
import { Page } from "@/components/ui/page";
import { ActionBar, LikeButton, PassButton } from "@/components/profile/action-bar";
import { ProfileSkeleton } from "@/components/profile/profile-skeleton";
import { ProfileView } from "@/components/profile/profile-view";
import { useLikeActions } from "@/components/profile/use-like-actions";
import type { LikeTarget } from "@/components/profile/types";
import { FiltersDialog } from "@/components/discover/filters-dialog";
import { activeFilterCount } from "@/components/discover/filters";
import { errorMessage } from "@/lib/utils";
import type { DiscoverProfile, Interest, UserPreferences } from "@/lib/types";

const PAGE_SIZE = 8;
const REFILL_AT = 2;

interface FilterData {
  preferences: UserPreferences;
  interests: Interest[];
}

async function loadFilterData(userId: string): Promise<FilterData> {
  const supabase = supabaseBrowser();
  const [prefs, interests] = await Promise.all([
    supabase
      .from("user_preferences")
      .select("user_id, min_age, max_age, genders, max_distance_km, intentions, city, interest_ids")
      .eq("user_id", userId)
      .single(),
    supabase.from("interests").select("id, name, category").order("category").order("name"),
  ]);
  if (prefs.error) throw prefs.error;
  if (interests.error) throw interests.error;
  return { preferences: prefs.data as UserPreferences, interests: (interests.data ?? []) as Interest[] };
}

export function DiscoverScreen() {
  const { user, settings } = useMe();
  const filters = useQuery<FilterData>(`discover:filters:${user.id}`, () => loadFilterData(user.id));
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  // Bumped whenever the filters change, which remounts the feed and starts it from the top.
  const [feedVersion, setFeedVersion] = React.useState(0);

  const filterCount = activeFilterCount(filters.data?.preferences);
  const visibility = settings?.profile_visibility ?? "everyone";

  function openFilters() {
    if (filters.data) setFiltersOpen(true);
    else if (!filters.loading) void filters.reload();
  }

  return (
    <Page className="max-w-xl">
      <header className="mb-5 flex items-end justify-between gap-4">
        <h1 className="text-[2.1rem] sm:text-[2.6rem]">Discover</h1>
        <Button
          variant="outline"
          size="sm"
          className="mb-1 h-11 gap-2"
          onClick={openFilters}
          disabled={filters.loading && !filters.data}
          aria-label={filterCount > 0 ? `Filters, ${filterCount} active` : "Filters"}
        >
          <SlidersHorizontal className="size-4" aria-hidden />
          Filters
          {filterCount > 0 ? (
            <span
              aria-hidden
              className="grid h-5 min-w-5 place-items-center rounded-full bg-wine px-1 text-[0.7rem] font-semibold leading-none text-paper"
            >
              {filterCount}
            </span>
          ) : null}
        </Button>
      </header>

      {visibility !== "everyone" ? (
        <Link
          href="/settings"
          className="mb-5 flex min-h-11 items-center gap-2.5 rounded-control border border-line bg-sand/70 px-4 py-2.5 text-sm text-ink-soft hover:border-ink-faint"
        >
          <EyeOff className="size-4 shrink-0" aria-hidden />
          <span className="flex-1">
            {visibility === "liked_only"
              ? "You are incognito: only people you like can see you"
              : "Your profile is paused"}
          </span>
          <span className="font-medium text-ink underline underline-offset-4">Change</span>
        </Link>
      ) : null}

      <Feed key={feedVersion} onAdjustFilters={openFilters} />

      {filters.data ? (
        <FiltersDialog
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          preferences={filters.data.preferences}
          interests={filters.data.interests}
          onSaved={(preferences) => {
            filters.setData((prev) => (prev ? { ...prev, preferences } : prev));
            setFeedVersion((v) => v + 1);
          }}
        />
      ) : null}
    </Page>
  );
}

interface FeedState {
  queue: DiscoverProfile[];
  phase: "loading" | "idle" | "error";
  error: string | null;
}

function Feed({ onAdjustFilters }: { onAdjustFilters: () => void }) {
  const { refresh: refreshUnread } = useUnread();
  const { sendLike, sendPass, matchDialog } = useLikeActions();
  const [state, setState] = React.useState<FeedState>({ queue: [], phase: "loading", error: null });
  const [busy, setBusy] = React.useState(false);

  // Bookkeeping that never affects rendering directly.
  const seen = React.useRef(new Set<string>());
  const cursor = React.useRef<{ ts: string; id: string } | null>(null);
  const exhausted = React.useRef(false);
  const inflight = React.useRef(false);

  const fetchMore = React.useCallback(async () => {
    if (inflight.current || exhausted.current) return;
    inflight.current = true;
    try {
      const fresh: DiscoverProfile[] = [];
      // Keep paging until there is someone new to show or the feed runs out.
      while (fresh.length === 0 && !exhausted.current) {
        const page = await rpc<DiscoverProfile[] | null>("discover_feed", {
          p_limit: PAGE_SIZE,
          p_before_ts: cursor.current?.ts ?? null,
          p_before_id: cursor.current?.id ?? null,
        });
        const rows = page ?? [];
        const last = rows[rows.length - 1];
        if (last?.sort_ts) cursor.current = { ts: last.sort_ts, id: last.id };
        if (rows.length < PAGE_SIZE || !last?.sort_ts) exhausted.current = true;
        for (const row of rows) {
          if (seen.current.has(row.id)) continue;
          seen.current.add(row.id);
          fresh.push(row);
        }
      }
      trackOnce("first_discovery_session");
      setState((s) => ({ queue: [...s.queue, ...fresh], phase: "idle", error: null }));
    } catch (err) {
      setState((s) => ({ ...s, phase: "error", error: errorMessage(err) }));
    } finally {
      inflight.current = false;
    }
  }, []);

  React.useEffect(() => {
    void fetchMore();
  }, [fetchMore]);

  function retry() {
    setState((s) => ({ ...s, phase: "loading", error: null }));
    void fetchMore();
  }

  /** Remove a person from the front of the queue and bring the next one to the top of the page. */
  function advance(personId: string) {
    const remaining = state.queue.filter((p) => p.id !== personId).length;
    const needsMore = remaining <= REFILL_AT && !exhausted.current;
    setState((s) => ({
      ...s,
      queue: s.queue.filter((p) => p.id !== personId),
      phase: needsMore ? "loading" : s.phase,
      error: needsMore ? null : s.error,
    }));
    window.scrollTo({ top: 0 });
    if (needsMore) void fetchMore();
  }

  const current = state.queue[0] ?? null;

  async function like(person: DiscoverProfile, target: LikeTarget, comment: string | null) {
    await sendLike(
      { id: person.id, name: person.display_name, photoPath: person.photos[0]?.path ?? null },
      target,
      comment,
    );
    advance(person.id);
    refreshUnread();
  }

  async function likeProfile(person: DiscoverProfile) {
    setBusy(true);
    try {
      await like(person, { type: "profile" }, null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function pass(person: DiscoverProfile) {
    // Optimistic: move on at once, and bring the person back if the pass was not saved.
    advance(person.id);
    sendPass(person.id).catch((err: unknown) => {
      setState((s) => (s.queue.some((p) => p.id === person.id) ? s : { ...s, queue: [person, ...s.queue] }));
      window.scrollTo({ top: 0 });
      toast.error(errorMessage(err));
    });
  }

  if (!current) {
    return (
      <>
        {state.phase === "loading" ? (
          <ProfileSkeleton />
        ) : state.phase === "error" ? (
          <ErrorState message={state.error} onRetry={retry} />
        ) : (
          <EmptyState
            icon={<Compass className="size-6" aria-hidden />}
            title="You have seen everyone who fits right now"
            action={
              <div className="flex flex-col gap-2">
                <Button onClick={onAdjustFilters}>Adjust filters</Button>
                <Button asChild variant="outline">
                  <Link href="/ads">Browse personal ads</Link>
                </Button>
              </div>
            }
          >
            New people join every day. Widen your filters, or see who has posted a personal ad.
          </EmptyState>
        )}
        {matchDialog}
      </>
    );
  }

  const name = current.display_name?.trim() || "this person";

  return (
    <>
      <ProfileView
        key={current.id}
        profile={current}
        className="animate-rise pb-28"
        menu={
          <PersonMenu
            tone="onPhoto"
            userId={current.id}
            name={current.display_name}
            onHide={() => pass(current)}
            onGone={() => advance(current.id)}
          />
        }
        onLikeItem={(target, comment) => like(current, target, comment)}
        onGone={() => advance(current.id)}
      />
      <ActionBar>
        <PassButton label={`Pass on ${name}`} disabled={busy} onClick={() => pass(current)} />
        <LikeButton label={`Like ${name}`} disabled={busy} onClick={() => void likeProfile(current)} />
      </ActionBar>
      {matchDialog}
    </>
  );
}
