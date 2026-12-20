"use client";

import * as React from "react";
import { Megaphone } from "lucide-react";
import { toast } from "sonner";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { card, FilterTabs, humanize, PersonCard, ReasonDialog, type ReasonRequest } from "@/components/admin/shared";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Page, PageHeader } from "@/components/ui/page";
import { AD_CATEGORIES, INTENTIONS, labelFor } from "@/lib/constants";
import type { AdminAd } from "@/lib/types";
import { cn, errorMessage, formatDate } from "@/lib/utils";

type AdStatus = AdminAd["moderation_status"];
type Tab = AdStatus | "all";
const TABS: ReadonlyArray<{ value: Tab; label: string }> = [
  { value: "pending_review", label: "Waiting for review" },
  { value: "approved", label: "Approved" },
  { value: "removed", label: "Removed" },
  { value: "all", label: "All" },
];
const EMPTY: Record<Tab, string> = {
  pending_review: "No ads waiting for review",
  approved: "No approved ads",
  removed: "No removed ads",
  all: "No ads yet",
};

export function AdsModeration() {
  const [tab, setTab] = React.useState<Tab>("pending_review");
  const q = useQuery<AdminAd[]>(`admin:ads:${tab}`, () => rpc<AdminAd[]>("admin_list_ads", { p_status: tab, p_limit: 100 }));
  const [request, setRequest] = React.useState<ReasonRequest | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  function applyStatus(id: string, status: AdStatus) {
    q.setData((prev) => prev && prev
      .map((a) => (a.id === id ? { ...a, moderation_status: status, is_active: status === "removed" ? false : a.is_active } : a))
      .filter((a) => tab === "all" || a.moderation_status === tab));
  }

  async function setStatus(ad: AdminAd, status: "approved" | "pending_review") {
    setBusy(`${ad.id}:${status}`);
    try {
      await rpc<null>("admin_set_ad_status", { p_ad: ad.id, p_status: status, p_reason: null });
      applyStatus(ad.id, status);
      toast.success(status === "approved" ? "Ad approved" : "Ad sent back to review");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  function askRemove(ad: AdminAd) {
    setRequest({
      title: "Remove this ad",
      description: `"${ad.title}" is taken down and switched off, and ${ad.owner.display_name || "the author"} is told it was removed.`,
      label: "Reason",
      required: true,
      confirmLabel: "Remove ad",
      destructive: true,
      successMessage: "Ad removed",
      run: async (reason) => {
        await rpc<null>("admin_set_ad_status", { p_ad: ad.id, p_status: "removed", p_reason: reason });
        applyStatus(ad.id, "removed");
      },
    });
  }

  return (
    <Page wide>
      <PageHeader title="Personal Ads" lede="Ads are held for review when the automatic check flags their wording. Up to 100 most recent ads are shown per tab." />
      <FilterTabs label="Ad status" value={tab} onChange={setTab} options={TABS} />

      {q.error ? (
        <ErrorState message={q.error} onRetry={() => void q.reload()} />
      ) : !q.data ? (
        <div className="space-y-3" aria-busy="true">
          <span className="sr-only" role="status">Loading ads</span>
          {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-48 rounded-card" />)}
        </div>
      ) : q.data.length === 0 ? (
        <EmptyState icon={<Megaphone className="size-6" aria-hidden />} title={EMPTY[tab]} />
      ) : (
        <ul className="space-y-4">
          {q.data.map((ad) => (
            <li key={ad.id} className={cn(card, "p-5")}>
              <div className="flex flex-wrap items-center gap-2">
                <Chip tone={ad.moderation_status === "approved" ? "ok" : ad.moderation_status === "removed" ? "danger" : "warn"}>
                  {ad.moderation_status === "pending_review" ? "Waiting for review" : humanize(ad.moderation_status)}
                </Chip>
                {!ad.is_active ? <Chip>Switched off</Chip> : null}
                {ad.open_reports > 0 ? (
                  <Chip tone="danger">{ad.open_reports} open {ad.open_reports === 1 ? "report" : "reports"}</Chip>
                ) : null}
                <span className="ml-auto text-xs text-ink-faint">
                  Posted {formatDate(ad.created_at)} · expires {formatDate(ad.expires_at)}
                </span>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-[1fr_16rem]">
                <div className="min-w-0">
                  <h2 className="text-xl">{ad.title}</h2>
                  <p className="mt-2 whitespace-pre-wrap break-words text-ink">{ad.description}</p>
                  <p className="mt-3 text-sm text-ink-soft">
                    {labelFor(AD_CATEGORIES, ad.category)} · {ad.city}{ad.area ? `, ${ad.area}` : ""} · {ad.availability} ·{" "}
                    {labelFor(INTENTIONS, ad.intention)}
                  </p>
                  {ad.moderation_flags.length ? (
                    <div className="mt-3">
                      <p className="text-xs font-medium uppercase tracking-wide text-ink-faint">Why it was held</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {ad.moderation_flags.map((f) => <Chip key={f} tone="warn">{humanize(f)}</Chip>)}
                      </div>
                    </div>
                  ) : null}
                </div>
                <div><PersonCard role="Author" person={ad.owner} /></div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2 border-t border-line/50 pt-4">
                {ad.moderation_status !== "approved" ? (
                  <Button size="sm" className="h-11" loading={busy === `${ad.id}:approved`} disabled={busy !== null}
                    onClick={() => void setStatus(ad, "approved")}>Approve</Button>
                ) : null}
                {ad.moderation_status !== "pending_review" ? (
                  <Button variant="outline" size="sm" className="h-11" loading={busy === `${ad.id}:pending_review`} disabled={busy !== null}
                    onClick={() => void setStatus(ad, "pending_review")}>Send back to review</Button>
                ) : null}
                {ad.moderation_status !== "removed" ? (
                  <Button variant="dangerOutline" size="sm" className="h-11 sm:ml-auto" onClick={() => askRemove(ad)}>Remove</Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      <ReasonDialog request={request} onClose={() => setRequest(null)} />
    </Page>
  );
}
