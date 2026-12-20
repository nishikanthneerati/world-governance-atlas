"use client";

import * as React from "react";
import Link from "next/link";
import { Info, ScanFace } from "lucide-react";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { Photo } from "@/components/app/photo";
import { card, dateTime, FilterTabs, ReasonDialog, type ReasonRequest } from "@/components/admin/shared";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Page, PageHeader } from "@/components/ui/page";
import type { AdminVerification } from "@/lib/types";
import { cn, timeAgo } from "@/lib/utils";

type Tab = AdminVerification["status"];
const TABS: ReadonlyArray<{ value: Tab; label: string }> = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

export function VerificationQueue() {
  const [tab, setTab] = React.useState<Tab>("pending");
  const q = useQuery<AdminVerification[]>(`admin:verifications:${tab}`,
    () => rpc<AdminVerification[]>("admin_list_verifications", { p_status: tab }));
  const [request, setRequest] = React.useState<ReasonRequest | null>(null);

  function ask(v: AdminVerification, approve: boolean) {
    const name = v.profile.display_name || "This person";
    setRequest({
      title: approve ? "Approve this verification" : "Reject this verification",
      description: approve
        ? v.kind === "photo"
          ? `You are confirming that the selfie appears to match ${name}'s profile photos. Their profile gets the verified mark. This is not proof of identity or legal age.`
          : `You are approving ${name}'s age check request. This does not add the verified mark and is not proof of identity or legal age.`
        : `${name} is told the request was not approved and can submit a new selfie.`,
      label: "Note",
      required: false,
      confirmLabel: approve ? "Approve" : "Reject",
      destructive: !approve,
      successMessage: approve ? "Verification approved" : "Verification rejected",
      run: async (note) => {
        await rpc<null>("admin_review_verification", { p_request: v.id, p_approve: approve, p_note: note || null });
        q.setData((prev) => prev && prev.filter((x) => x.id !== v.id));
      },
    });
  }

  return (
    <Page wide>
      <PageHeader title="Verification" lede="Compare each selfie with the person's profile photos. Oldest requests first, up to 100." />

      <div className="mb-5 flex gap-3 rounded-control border border-warn/30 bg-warn/5 p-4 text-sm text-ink">
        <Info className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden />
        <p>
          <span className="font-medium">What approving means:</span> this selfie appears to match the profile photos.
          It is not proof of identity or legal age. If you suspect someone is under 18, open their user page and act
          on the account instead.
        </p>
      </div>

      <FilterTabs label="Request status" value={tab} onChange={setTab} options={TABS} />

      {q.error ? (
        <ErrorState message={q.error} onRetry={() => void q.reload()} />
      ) : !q.data ? (
        <div className="grid gap-4 md:grid-cols-2" aria-busy="true">
          <span className="sr-only" role="status">Loading requests</span>
          {Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="h-96 rounded-card" />)}
        </div>
      ) : q.data.length === 0 ? (
        <EmptyState icon={<ScanFace className="size-6" aria-hidden />} title={`No ${tab} requests`} />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {q.data.map((v) => {
            const name = v.profile.display_name || "No name";
            return (
              <li key={v.id} className={cn(card, "p-5")}>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-sans text-base font-semibold tracking-normal text-ink">
                    {name}{v.profile.age != null ? <span className="font-normal text-ink-soft">, {v.profile.age}</span> : null}
                  </h2>
                  <Chip>{v.kind === "photo" ? "Photo check" : "Age check"}</Chip>
                  {v.status !== "pending" ? <Chip tone={v.status === "approved" ? "ok" : "danger"}>{v.status === "approved" ? "Approved" : "Rejected"}</Chip> : null}
                  <time dateTime={v.created_at} title={dateTime(v.created_at)} className="ml-auto text-xs text-ink-faint">
                    Sent {timeAgo(v.created_at)}
                  </time>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <figure>
                    <Photo bucket="verification" path={v.selfie_path} alt={`Selfie submitted by ${name}`} className="aspect-[4/5] rounded-control" eager />
                    <figcaption className="mt-1.5 text-xs text-ink-soft">{v.selfie_path ? "Submitted selfie" : "No selfie submitted"}</figcaption>
                  </figure>
                  <figure>
                    <Photo path={v.profile.photo_path} alt={`Main profile photo of ${name}`} className="aspect-[4/5] rounded-control" eager />
                    <figcaption className="mt-1.5 text-xs text-ink-soft">{v.profile.photo_path ? "Main profile photo" : "No profile photo"}</figcaption>
                  </figure>
                </div>

                <p className="mt-3 text-sm">
                  <Link href={`/admin/users/${v.profile.id}`} className="inline-flex min-h-11 items-center text-wine underline underline-offset-4">
                    See all of {name}&rsquo;s photos
                  </Link>
                </p>

                {v.status !== "pending" ? (
                  <p className="text-sm text-ink-soft">
                    Reviewed {dateTime(v.reviewed_at)}{v.reviewer_note ? ` · Note: ${v.reviewer_note}` : ""}
                  </p>
                ) : (
                  <div className="mt-2 flex gap-2 border-t border-line/50 pt-4">
                    <Button size="sm" className="h-11 flex-1" onClick={() => ask(v, true)}>Approve</Button>
                    <Button variant="dangerOutline" size="sm" className="h-11 flex-1" onClick={() => ask(v, false)}>Reject</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ReasonDialog request={request} onClose={() => setRequest(null)} />
    </Page>
  );
}
