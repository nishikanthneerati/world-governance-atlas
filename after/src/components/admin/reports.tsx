"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Inbox } from "lucide-react";
import { toast } from "sonner";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { Photo } from "@/components/app/photo";
import { card, dateTime, FilterTabs, humanize, PersonCard, ReasonDialog, type ReasonRequest } from "@/components/admin/shared";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Page, PageHeader } from "@/components/ui/page";
import { REPORT_CATEGORIES, labelFor } from "@/lib/constants";
import type { AdminReport } from "@/lib/types";
import { cn, errorMessage, timeAgo } from "@/lib/utils";

type Tab = "open" | "resolved" | "dismissed" | "all";
const TABS: ReadonlyArray<{ value: Tab; label: string }> = [
  { value: "open", label: "Open" },
  { value: "resolved", label: "Resolved" },
  { value: "dismissed", label: "Dismissed" },
  { value: "all", label: "All" },
];
const EMPTY: Record<Tab, string> = {
  open: "No open reports",
  resolved: "No resolved reports",
  dismissed: "No dismissed reports",
  all: "No reports yet",
};

const TARGET_LABEL: Record<AdminReport["target_type"], string> = {
  profile: "Profile", photo: "Photo", ad: "Personal Ad", message: "Message", conversation: "Conversation",
};

function isPriority(r: AdminReport): boolean {
  return r.category === "underage" || r.category === "threats_extortion";
}

function inTab(status: AdminReport["status"], tab: Tab): boolean {
  if (tab === "all") return true;
  if (tab === "open") return status === "open" || status === "reviewing";
  return status === tab;
}

function text(ctx: Record<string, unknown> | null, key: string): string | null {
  const v = ctx?.[key];
  return typeof v === "string" && v ? v : null;
}

function ContextBlock({ report }: { report: AdminReport }) {
  const ctx = report.context;
  const reportedName = report.reported?.display_name || "this person";
  const box = "rounded-control border border-line/70 bg-ivory/60 p-3";

  if (report.target_type === "ad") {
    if (!ctx) return <p className="text-sm text-ink-soft">The reported ad no longer exists.</p>;
    return (
      <div className={box}>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-faint">Reported ad</p>
          {ctx.moderation_status === "removed" ? <Chip tone="danger">Already removed</Chip> : null}
          {ctx.moderation_status === "pending_review" ? <Chip tone="warn">Waiting for review</Chip> : null}
        </div>
        <p className="mt-2 font-medium text-ink">{text(ctx, "title")}</p>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-soft">{text(ctx, "description")}</p>
      </div>
    );
  }
  if (report.target_type === "photo") {
    if (!ctx) return <p className="text-sm text-ink-soft">The reported photo has been deleted by its owner.</p>;
    return (
      <div className={box}>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-faint">Reported photo</p>
          <Chip tone={ctx.is_private ? "wine" : "plain"}>{ctx.is_private ? "Private photo" : "Public photo"}</Chip>
          {ctx.moderation_status === "removed" ? <Chip tone="danger">Already removed</Chip> : null}
        </div>
        <Photo path={text(ctx, "path")} alt={`Reported photo from ${reportedName}`} className="mt-3 aspect-[4/5] w-full max-w-56 rounded-control" />
      </div>
    );
  }
  if (report.target_type === "message") {
    return (
      <div className={box}>
        <p className="text-xs font-medium uppercase tracking-wide text-ink-faint">Reported message</p>
        {!ctx ? (
          <p className="mt-2 text-sm text-ink-soft">The message no longer exists.</p>
        ) : (
          <>
            <blockquote className="mt-2 whitespace-pre-wrap break-words border-l-2 border-line pl-3 text-ink">
              {text(ctx, "body") ?? (
                <span className="text-ink-soft">
                  {ctx.kind === "text" ? "No text." : `${humanize(text(ctx, "kind") ?? "media")} message. The file is not shown to moderators.`}
                </span>
              )}
            </blockquote>
            <p className="mt-2 text-xs text-ink-faint">
              Sent {dateTime(text(ctx, "created_at"))}{ctx.deleted ? " · since deleted by the sender" : ""}
            </p>
          </>
        )}
        <p className="mt-2 text-xs text-ink-soft">
          Only the reported message is disclosed to moderators. The rest of the conversation stays private.
        </p>
      </div>
    );
  }
  return (
    <p className="text-sm text-ink-soft">
      This report is about {report.target_type === "conversation" ? "a conversation with" : "the profile of"}{" "}
      {report.reported ? (
        <Link href={`/admin/users/${report.reported.id}`} className="text-wine underline underline-offset-4">{reportedName}</Link>
      ) : "an account that no longer exists"}
      .{report.target_type === "conversation" ? " Conversation contents are not disclosed to moderators." : ""}
    </p>
  );
}

export function Reports() {
  const [tab, setTab] = React.useState<Tab>("open");
  const q = useQuery<AdminReport[]>(`admin:reports:${tab}`, () => rpc<AdminReport[]>("admin_list_reports", { p_status: tab, p_limit: 100 }));
  const [request, setRequest] = React.useState<ReasonRequest | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  // Stable sort: urgent categories first, newest first within each group (server order).
  const reports = React.useMemo(
    () => (q.data ? [...q.data].sort((a, b) => Number(isPriority(b)) - Number(isPriority(a))) : null),
    [q.data],
  );

  function applyStatus(id: string, status: AdminReport["status"], note: string) {
    q.setData((prev) => prev && prev
      .map((r) => (r.id === id ? { ...r, status, resolution_note: note || r.resolution_note } : r))
      .filter((r) => inTab(r.status, tab)));
  }

  async function startReview(r: AdminReport) {
    setBusy(r.id);
    try {
      await rpc<null>("admin_resolve_report", { p_report: r.id, p_status: "reviewing", p_note: null });
      applyStatus(r.id, "reviewing", "");
      toast.success("Marked as in review");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  function askClose(r: AdminReport, status: "resolved" | "dismissed") {
    setRequest({
      title: status === "resolved" ? "Resolve this report" : "Dismiss this report",
      description: status === "resolved"
        ? "Use this once you have acted on the report. Resolving does not change the reported account by itself."
        : "Use this when the report does not need action. Nothing happens to the reported account.",
      label: "Note",
      required: false,
      confirmLabel: status === "resolved" ? "Resolve report" : "Dismiss report",
      successMessage: status === "resolved" ? "Report resolved" : "Report dismissed",
      run: async (note) => {
        await rpc<null>("admin_resolve_report", { p_report: r.id, p_status: status, p_note: note || null });
        applyStatus(r.id, status, note);
      },
    });
  }

  function askRemoveTarget(r: AdminReport) {
    const isPhoto = r.target_type === "photo";
    const who = r.reported?.display_name || "The owner";
    setRequest({
      title: isPhoto ? "Remove this photo" : "Remove this ad",
      description: isPhoto
        ? `The photo is hidden from everyone and ${who} is told a photo was removed. The report stays open until you resolve it.`
        : `The ad is taken down and ${who} is told it was removed. The report stays open until you resolve it.`,
      label: "Reason",
      required: true,
      confirmLabel: isPhoto ? "Remove photo" : "Remove ad",
      destructive: true,
      successMessage: isPhoto ? "Photo removed" : "Ad removed",
      run: async (reason) => {
        if (isPhoto) await rpc<null>("admin_remove_photo", { p_photo: r.target_id, p_reason: reason });
        else await rpc<null>("admin_set_ad_status", { p_ad: r.target_id, p_status: "removed", p_reason: reason });
        q.setData((prev) => prev && prev.map((x) =>
          x.target_type === r.target_type && x.target_id === r.target_id && x.context
            ? { ...x, context: { ...x.context, moderation_status: "removed" } }
            : x));
      },
    });
  }

  return (
    <Page wide>
      <PageHeader title="Reports" lede="Underage and threat or extortion reports are listed first. Up to 100 most recent reports are shown per tab." />
      <FilterTabs label="Report status" value={tab} onChange={setTab} options={TABS} />

      {q.error ? (
        <ErrorState message={q.error} onRetry={() => void q.reload()} />
      ) : !reports ? (
        <div className="space-y-3" aria-busy="true">
          <span className="sr-only" role="status">Loading reports</span>
          {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-56 rounded-card" />)}
        </div>
      ) : reports.length === 0 ? (
        <EmptyState icon={<Inbox className="size-6" aria-hidden />} title={EMPTY[tab]}>
          {tab === "open" ? "New reports appear here as soon as they are sent." : null}
        </EmptyState>
      ) : (
        <ul className="space-y-4">
          {reports.map((r) => {
            const priority = isPriority(r);
            const isOpen = r.status === "open" || r.status === "reviewing";
            const canRemove =
              (r.target_type === "photo" || r.target_type === "ad") && r.target_id && r.context && r.context.moderation_status !== "removed";
            return (
              <li key={r.id} className={cn(card, "p-5", priority && isOpen && "border-2 border-danger/50")}>
                <div className="flex flex-wrap items-center gap-2">
                  {priority ? (
                    <Chip tone="danger"><AlertTriangle className="size-3.5" aria-hidden />Priority</Chip>
                  ) : null}
                  <h2 className="font-sans text-base font-semibold tracking-normal text-ink">{labelFor(REPORT_CATEGORIES, r.category)}</h2>
                  <Chip>{TARGET_LABEL[r.target_type] ?? humanize(r.target_type)}</Chip>
                  <Chip tone={r.status === "open" ? "warn" : r.status === "reviewing" ? "wine" : r.status === "resolved" ? "ok" : "plain"}>
                    {r.status === "reviewing" ? "In review" : humanize(r.status)}
                  </Chip>
                  <time dateTime={r.created_at} title={dateTime(r.created_at)} className="ml-auto text-xs text-ink-faint">
                    {timeAgo(r.created_at)}
                  </time>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <PersonCard role="Reported by" person={r.reporter} />
                  <PersonCard
                    role="Reported person" person={r.reported} status={r.reported?.status}
                    note={r.reported ? (
                      <span className="text-xs text-ink-soft">
                        {r.open_against_user} open {r.open_against_user === 1 ? "report" : "reports"} against them
                      </span>
                    ) : null}
                  />
                </div>

                <div className="mt-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-ink-faint">What the reporter wrote</p>
                  {r.details ? (
                    <p className="mt-1 whitespace-pre-wrap break-words text-ink">{r.details}</p>
                  ) : (
                    <p className="mt-1 text-sm text-ink-soft">No details given.</p>
                  )}
                </div>

                <div className="mt-4"><ContextBlock report={r} /></div>

                {r.resolution_note ? (
                  <p className="mt-4 text-sm text-ink-soft">
                    <span className="font-medium text-ink">Moderator note:</span> {r.resolution_note}
                    {r.resolved_at ? ` (${dateTime(r.resolved_at)})` : ""}
                  </p>
                ) : null}

                <div className="mt-5 flex flex-wrap gap-2 border-t border-line/50 pt-4">
                  {r.status === "open" ? (
                    <Button variant="outline" size="sm" className="h-11" loading={busy === r.id} onClick={() => void startReview(r)}>
                      Start review
                    </Button>
                  ) : null}
                  {isOpen ? (
                    <>
                      <Button size="sm" className="h-11" onClick={() => askClose(r, "resolved")}>Resolve</Button>
                      <Button variant="outline" size="sm" className="h-11" onClick={() => askClose(r, "dismissed")}>Dismiss</Button>
                    </>
                  ) : null}
                  {r.reported ? (
                    <Button asChild variant="ghost" size="sm" className="h-11">
                      <Link href={`/admin/users/${r.reported.id}`}>Open user</Link>
                    </Button>
                  ) : null}
                  {canRemove ? (
                    <Button variant="dangerOutline" size="sm" className="h-11 sm:ml-auto" onClick={() => askRemoveTarget(r)}>
                      {r.target_type === "photo" ? "Remove photo" : "Remove ad"}
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ReasonDialog request={request} onClose={() => setRequest(null)} />
    </Page>
  );
}
