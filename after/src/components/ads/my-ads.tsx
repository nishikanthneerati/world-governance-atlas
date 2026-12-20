"use client";

import * as React from "react";
import Link from "next/link";
import { PenLine, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ConfirmDialog } from "@/components/ui/confirm";
import { EmptyState, ErrorState } from "@/components/ui/feedback";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { AdNotice, AdNoticeSkeleton } from "@/components/ads/ad-notice";
import { adStatus, endsLabel, isoDaysFromNow, type AdStatus } from "@/components/ads/ad-utils";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage, formatDate, timeAgo } from "@/lib/utils";
import type { MyAd } from "@/lib/types";

const STATUS: Record<AdStatus, { label: string; tone: "ok" | "plain" | "warn" | "danger" }> = {
  live: { label: "Live", tone: "ok" },
  paused: { label: "Paused", tone: "plain" },
  expired: { label: "Expired", tone: "plain" },
  pending: { label: "Waiting for review", tone: "warn" },
  removed: { label: "Removed by a moderator", tone: "danger" },
};

const EXTEND_DAYS = 14;

type AdPatch = Partial<Pick<MyAd, "is_active" | "expires_at">>;

export function MyAds() {
  const { data, error, reload, setData } = useQuery<MyAd[]>("ads:mine", () => rpc<MyAd[]>("my_ads"));
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState<MyAd | null>(null);
  const [deleteBusy, setDeleteBusy] = React.useState(false);

  /** Apply a change straight away, then confirm it with the server; put the old row back if it fails. */
  async function patch(ad: MyAd, change: AdPatch, done: string) {
    setBusyId(ad.id);
    setData((prev) => (prev ? prev.map((a) => (a.id === ad.id ? { ...a, ...change } : a)) : prev));
    try {
      const { data: row, error: updateError } = await supabaseBrowser()
        .from("personal_ads")
        .update(change)
        .eq("id", ad.id)
        .select("is_active, expires_at, moderation_status, moderation_flags")
        .single();
      if (updateError) throw updateError;
      // The server may clamp the end date or change the review status.
      const saved = row as Pick<MyAd, "is_active" | "expires_at" | "moderation_status" | "moderation_flags">;
      setData((prev) => (prev ? prev.map((a) => (a.id === ad.id ? { ...a, ...saved } : a)) : prev));
      toast.success(done);
    } catch (err) {
      setData((prev) => (prev ? prev.map((a) => (a.id === ad.id ? ad : a)) : prev));
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(ad: MyAd) {
    setDeleteBusy(true);
    try {
      const { error: deleteError } = await supabaseBrowser().from("personal_ads").delete().eq("id", ad.id);
      if (deleteError) throw deleteError;
      setData((prev) => (prev ? prev.filter((a) => a.id !== ad.id) : prev));
      setDeleting(null);
      toast.success("Ad deleted");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleteBusy(false);
    }
  }

  if (error) return <ErrorState message={error} onRetry={() => void reload()} />;
  if (!data) {
    return (
      <div className="space-y-4">
        <span className="sr-only" role="status">Loading your ads</span>
        <AdNoticeSkeleton />
        <AdNoticeSkeleton />
      </div>
    );
  }
  if (data.length === 0) {
    return (
      <EmptyState
        icon={<PenLine className="size-6" aria-hidden />}
        title="You have not posted an ad"
        action={
          <Button asChild>
            <Link href="/ads/new">Post an ad</Link>
          </Button>
        }
      >
        <p>Say what you would like to do and who you would like to do it with. It takes a minute.</p>
      </EmptyState>
    );
  }

  return (
    <div>
      <Button asChild block size="lg">
        <Link href="/ads/new">
          <Plus className="size-5" aria-hidden /> Post an ad
        </Link>
      </Button>

      <ul className="mt-5 space-y-4">
        {data.map((ad) => {
          const status = adStatus(ad);
          const busy = busyId === ad.id;
          return (
            <li key={ad.id}>
              <AdNotice
                ad={ad}
                meta={`Posted ${timeAgo(ad.created_at)}`}
                corner={<Chip tone={STATUS[status].tone} className="mr-2">{STATUS[status].label}</Chip>}
                footer={
                  <div className="space-y-4 border-t border-line/70 pt-4">
                    <StatusNote ad={ad} status={status} />
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
                      <p className="text-ink-soft">
                        {status === "expired"
                          ? `Ended ${formatDate(ad.expires_at)}`
                          : status === "removed"
                            ? null
                            : `${endsLabel(ad.expires_at)}, on ${formatDate(ad.expires_at)}`}
                      </p>
                      {ad.interest_count > 0 ? (
                        <Link href="/likes" className="inline-flex min-h-11 items-center font-medium text-wine underline-offset-4 hover:underline">
                          {ad.interest_count === 1 ? "1 person is interested" : `${ad.interest_count} people are interested`}
                        </Link>
                      ) : (
                        <span className="inline-flex min-h-11 items-center text-ink-faint">No interest yet</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {status !== "removed" ? (
                        <Button asChild variant="outline" size="sm" className="h-11">
                          <Link href={`/ads/${ad.id}/edit`}>Edit</Link>
                        </Button>
                      ) : null}
                      {status === "live" || status === "paused" || status === "pending" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-11"
                          disabled={busy}
                          onClick={() =>
                            void patch(ad, { is_active: !ad.is_active }, ad.is_active ? "Ad paused" : "Ad resumed")
                          }
                        >
                          {ad.is_active ? "Pause" : "Resume"}
                        </Button>
                      ) : null}
                      {status !== "removed" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-11"
                          disabled={busy}
                          onClick={() =>
                            void patch(ad, { expires_at: isoDaysFromNow(EXTEND_DAYS) }, `Your ad now runs for ${EXTEND_DAYS} more days`)
                          }
                        >
                          {status === "expired" ? `Run for ${EXTEND_DAYS} more days` : "Extend"}
                        </Button>
                      ) : null}
                      <Button variant="dangerOutline" size="sm" className="h-11" disabled={busy} onClick={() => setDeleting(ad)}>
                        Delete
                      </Button>
                    </div>
                  </div>
                }
              />
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && !deleteBusy && setDeleting(null)}
        title="Delete this ad?"
        description={
          deleting
            ? `"${deleting.title}" will be removed for good. People who already showed interest stay in your likes.`
            : ""
        }
        confirmLabel="Delete ad"
        destructive
        loading={deleteBusy}
        onConfirm={() => (deleting ? remove(deleting) : undefined)}
      />
    </div>
  );
}

function StatusNote({ ad, status }: { ad: MyAd; status: AdStatus }) {
  const box = "rounded-control px-4 py-3 text-sm leading-relaxed";
  if (status === "pending") {
    return (
      <p className={`${box} border border-warn/30 bg-warn/5 text-ink`}>
        A moderator is checking this ad before it goes live. Ads that mention contact details, links, payment or
        similar are always checked first. You can edit the text to remove them, and the ad is screened again when you save.
        {!ad.is_active ? " It is also paused, so it will stay hidden until you resume it." : ""}
      </p>
    );
  }
  if (status === "removed") {
    return (
      <p className={`${box} border border-danger/30 bg-danger/5 text-ink`}>
        A moderator removed this ad because it broke the{" "}
        <Link href="/guidelines" className="font-medium text-wine underline underline-offset-4">community guidelines</Link>.
        It cannot be edited or shown again. You can delete it.
      </p>
    );
  }
  if (status === "expired") {
    return <p className={`${box} bg-sand/70 text-ink-soft`}>This ad has ended and is no longer shown. Run it again to bring it back.</p>;
  }
  if (status === "paused") {
    return <p className={`${box} bg-sand/70 text-ink-soft`}>Paused ads are hidden from everyone until you resume them.</p>;
  }
  return null;
}
