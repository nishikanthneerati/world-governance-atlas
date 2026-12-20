"use client";

import * as React from "react";
import Link from "next/link";
import { BadgeCheck, Check, ScrollText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ChoiceChip } from "@/components/ui/chip";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState, ErrorState } from "@/components/ui/feedback";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/field";
import { useMe } from "@/components/app/auth-provider";
import { MatchDialog } from "@/components/app/match-dialog";
import { Avatar } from "@/components/app/photo";
import { PersonMenu } from "@/components/app/safety";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { AdNotice, AdNoticeSkeleton } from "@/components/ads/ad-notice";
import { AD_PAGE_SIZE, endsLabel } from "@/components/ads/ad-utils";
import { AD_CATEGORIES, INTENTIONS, type AdCategory, type Intention } from "@/lib/constants";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage, timeAgo } from "@/lib/utils";
import type { BrowseAd, LikeResult } from "@/lib/types";

interface AdPage {
  items: BrowseAd[];
  /** False once a page came back short: there is nothing older to fetch. */
  more: boolean;
}

interface Filters {
  category: AdCategory | null;
  city: string;
  intention: Intention | null;
}

function fetchAds(filters: Filters, before: string | null): Promise<BrowseAd[]> {
  return rpc<BrowseAd[]>("browse_ads", {
    p_category: filters.category,
    p_city: filters.city || null,
    p_intention: filters.intention,
    p_limit: AD_PAGE_SIZE,
    p_before: before,
  });
}

export function BrowseAds() {
  const { user, profile } = useMe();
  const [category, setCategory] = React.useState<AdCategory | null>(null);
  const [intention, setIntention] = React.useState<Intention | null>(null);
  const [cityInput, setCityInput] = React.useState("");
  const [city, setCity] = React.useState("");
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [interestIn, setInterestIn] = React.useState<BrowseAd | null>(null);
  const [match, setMatch] = React.useState<{ name: string | null; photoPath: string | null; conversationId: string | null } | null>(null);

  // The typed city becomes a filter a moment after typing stops.
  React.useEffect(() => {
    const next = cityInput.trim();
    const timer = window.setTimeout(() => setCity(next), 350);
    return () => window.clearTimeout(timer);
  }, [cityInput]);

  const filters = React.useMemo<Filters>(() => ({ category, city, intention }), [category, city, intention]);
  const key = `ads:${category ?? ""}:${city.toLowerCase()}:${intention ?? ""}`;
  const keyRef = React.useRef(key);
  React.useEffect(() => {
    keyRef.current = key;
  }, [key]);

  const { data, error, loading, reload, setData } = useQuery<AdPage>(key, async () => {
    const items = await fetchAds(filters, null);
    return { items, more: items.length === AD_PAGE_SIZE };
  });

  // Only needed for the match moment, so it is fine if this is missing.
  const myPhoto = useQuery<string | null>(`ads:my-photo:${user.id}`, async () => {
    const { data: row } = await supabaseBrowser()
      .from("profile_photos")
      .select("storage_path")
      .eq("user_id", user.id)
      .eq("is_primary", true)
      .maybeSingle();
    return (row as { storage_path: string } | null)?.storage_path ?? null;
  });

  async function loadMore() {
    const last = data?.items.at(-1);
    if (!last || loadingMore) return;
    const startedFor = key;
    setLoadingMore(true);
    try {
      const older = await fetchAds(filters, last.created_at);
      if (keyRef.current !== startedFor) return;
      setData((prev) => {
        if (!prev) return prev;
        const seen = new Set(prev.items.map((a) => a.id));
        return { items: [...prev.items, ...older.filter((a) => !seen.has(a.id))], more: older.length === AD_PAGE_SIZE };
      });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  }

  function markInterested(adId: string) {
    setData((prev) => (prev ? { ...prev, items: prev.items.map((a) => (a.id === adId ? { ...a, i_am_interested: true } : a)) } : prev));
  }

  function removeAuthor(ownerId: string) {
    setData((prev) => (prev ? { ...prev, items: prev.items.filter((a) => a.owner.id !== ownerId) } : prev));
  }

  const myCity = profile.city?.trim() ?? "";
  const onMyCity = myCity !== "" && cityInput.trim().toLowerCase() === myCity.toLowerCase();
  const filtered = category !== null || intention !== null || city !== "";

  function clearFilters() {
    setCategory(null);
    setIntention(null);
    setCityInput("");
    setCity("");
  }

  return (
    <div>
      <div role="group" aria-label="Category" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:-mx-8 sm:px-8">
        <ChoiceChip selected={category === null} onClick={() => setCategory(null)} className="shrink-0">
          All
        </ChoiceChip>
        {AD_CATEGORIES.map((c) => (
          <ChoiceChip key={c.value} selected={category === c.value} onClick={() => setCategory(c.value)} className="shrink-0">
            {c.label}
          </ChoiceChip>
        ))}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label="City" htmlFor="ads-city" hint={cityInput.trim() ? undefined : "Leave empty to see ads from everywhere."}>
          <div className="flex gap-2">
            <Input
              id="ads-city"
              type="search"
              inputMode="search"
              autoComplete="off"
              enterKeyHint="search"
              maxLength={80}
              placeholder="Everywhere"
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
            />
            {myCity ? (
              <ChoiceChip
                selected={onMyCity}
                onClick={() => {
                  const next = onMyCity ? "" : myCity;
                  setCityInput(next);
                  setCity(next);
                }}
                className="h-12 shrink-0"
              >
                My city
              </ChoiceChip>
            ) : null}
          </div>
        </Field>
        <Field label="Hoping for" htmlFor="ads-intention">
          <Select
            id="ads-intention"
            value={intention ?? ""}
            onChange={(e) => setIntention((e.target.value || null) as Intention | null)}
          >
            <option value="">Anything</option>
            {INTENTIONS.map((i) => (
              <option key={i.value} value={i.value}>{i.label}</option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="mt-6" aria-busy={loading}>
        {error ? (
          <ErrorState message={error} onRetry={() => void reload()} />
        ) : !data ? (
          <div className="space-y-4">
            <span className="sr-only" role="status">Loading ads</span>
            <AdNoticeSkeleton />
            <AdNoticeSkeleton />
            <AdNoticeSkeleton />
          </div>
        ) : data.items.length === 0 ? (
          <EmptyState
            icon={<ScrollText className="size-6" aria-hidden />}
            title="No ads match"
            action={
              <div className="flex flex-col items-center gap-2">
                <Button asChild>
                  <Link href="/ads/new">Post an ad</Link>
                </Button>
                {filtered ? (
                  <Button variant="quiet" onClick={clearFilters}>Clear filters</Button>
                ) : null}
              </div>
            }
          >
            <p>Be the first to post one.</p>
          </EmptyState>
        ) : (
          <>
            <ul className="space-y-4">
              {data.items.map((ad) => (
                <li key={ad.id}>
                  <AdNotice
                    ad={ad}
                    meta={`Posted ${timeAgo(ad.created_at)}`}
                    corner={
                      <PersonMenu
                        userId={ad.owner.id}
                        name={ad.owner.display_name}
                        reportTarget={{ type: "ad", id: ad.id }}
                        onGone={() => removeAuthor(ad.owner.id)}
                      />
                    }
                    footer={
                      <div className="flex flex-col gap-4 border-t border-line/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
                        <Link
                          href={`/profile/${ad.owner.id}`}
                          className="group -m-1 flex min-h-11 min-w-0 items-center gap-3 rounded-control p-1"
                        >
                          <Avatar path={ad.owner.photo_path} name={ad.owner.display_name} size="sm" />
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5 font-medium text-ink group-hover:underline group-hover:underline-offset-4">
                              <span className="truncate">
                                {ad.owner.display_name ?? "Someone"}
                                {ad.owner.age !== null ? `, ${ad.owner.age}` : ""}
                              </span>
                              {ad.owner.is_verified ? (
                                <>
                                  <BadgeCheck className="size-4 shrink-0 text-wine" aria-hidden />
                                  <span className="sr-only">Verified</span>
                                </>
                              ) : null}
                            </span>
                            <span className="block text-[0.8rem] text-ink-faint">{endsLabel(ad.expires_at)}</span>
                          </span>
                        </Link>
                        {ad.i_am_interested ? (
                          <p className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-wine-deep">
                            <Check className="size-4" aria-hidden /> Interest sent
                          </p>
                        ) : (
                          <Button className="shrink-0" onClick={() => setInterestIn(ad)}>I&apos;m interested</Button>
                        )}
                      </div>
                    }
                  />
                </li>
              ))}
            </ul>
            <div className="mt-6 flex justify-center">
              {data.more ? (
                <Button variant="outline" loading={loadingMore} onClick={() => void loadMore()}>Load more</Button>
              ) : data.items.length >= AD_PAGE_SIZE ? (
                <p className="text-sm text-ink-faint">That is every ad for now.</p>
              ) : null}
            </div>
          </>
        )}
      </div>

      {interestIn ? (
        <InterestSheet
          key={interestIn.id}
          ad={interestIn}
          onClose={() => setInterestIn(null)}
          onSent={(result) => {
            const ad = interestIn;
            markInterested(ad.id);
            setInterestIn(null);
            if (result.matched) {
              setMatch({
                name: ad.owner.display_name,
                photoPath: ad.owner.photo_path,
                conversationId: result.conversation_id ?? null,
              });
            } else {
              toast.success("Interest sent. If they like you back, you match.");
            }
          }}
        />
      ) : null}

      <MatchDialog
        match={match}
        myPhotoPath={myPhoto.data}
        myName={profile.display_name}
        onOpenChange={(open) => !open && setMatch(null)}
      />
    </div>
  );
}

const NOTE_MAX = 300;

function InterestSheet({ ad, onClose, onSent }: { ad: BrowseAd; onClose: () => void; onSent: (result: LikeResult) => void }) {
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const name = ad.owner.display_name ?? "the author";

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const result = await rpc<LikeResult>("express_ad_interest", { p_ad: ad.id, p_note: note.trim() || null });
      onSent(result);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        title="Tell them you are interested"
        description={`${name} will see your profile alongside this ad. You can only message each other if they like you back.`}
      >
        <p className="display rounded-control bg-sand/70 px-4 py-3 text-lg leading-snug">{ad.title}</p>
        <Field
          label="Add a note"
          htmlFor="ad-interest-note"
          optional
          counter={`${note.length}/${NOTE_MAX}`}
          hint="A line about why this caught your eye. No contact details."
          className="mt-4"
        >
          <Textarea
            id="ad-interest-note"
            value={note}
            maxLength={NOTE_MAX}
            onChange={(e) => setNote(e.target.value)}
            placeholder="I know just the place"
          />
        </Field>
        <div className="mt-4 space-y-3">
          <FormError message={error} />
          <Button block loading={busy} onClick={() => void send()}>Send interest</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
