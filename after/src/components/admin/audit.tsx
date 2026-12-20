"use client";

import * as React from "react";
import Link from "next/link";
import { ScrollText } from "lucide-react";
import { toast } from "sonner";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { card, dateTime, humanize } from "@/components/admin/shared";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Page, PageHeader } from "@/components/ui/page";
import type { AdminAuditEntry } from "@/lib/types";
import { cn, errorMessage } from "@/lib/utils";

const PAGE = 100;

function show(value: unknown): string {
  if (value === null || value === undefined || value === "") return "–";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string" || typeof value === "number") return String(value);
  return JSON.stringify(value);
}

function Details({ details }: { details: Record<string, unknown> | null }) {
  const entries = Object.entries(details ?? {});
  if (entries.length === 0) return <span className="text-ink-faint">–</span>;
  return (
    <dl className="space-y-0.5">
      {entries.map(([k, v]) => (
        <div key={k} className="flex gap-1.5">
          <dt className="shrink-0 text-ink-faint">{humanize(k)}:</dt>
          <dd className="min-w-0 break-words text-ink">{show(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Target({ entry }: { entry: AdminAuditEntry }) {
  if (!entry.target_type) return <span className="text-ink-faint">–</span>;
  const label = humanize(entry.target_type);
  if (entry.target_type === "profile" && entry.target_id) {
    return (
      <Link href={`/admin/users/${entry.target_id}`} className="text-wine underline underline-offset-4">
        {label} <span className="font-mono text-xs">{entry.target_id.slice(0, 8)}</span>
      </Link>
    );
  }
  return (
    <span title={entry.target_id ?? undefined}>
      {label} {entry.target_id ? <span className="font-mono text-xs text-ink-soft">{entry.target_id.slice(0, 8)}</span> : null}
    </span>
  );
}

export function AuditLog() {
  const q = useQuery<AdminAuditEntry[]>("admin:audit", () => rpc<AdminAuditEntry[]>("admin_audit_log", { p_limit: PAGE, p_before: null }));
  // The last page size seen by "Load more"; null until it has been used.
  const [lastPage, setLastPage] = React.useState<number | null>(null);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const rows = q.data;
  const mayHaveMore = rows ? (lastPage ?? rows.length) >= PAGE : false;

  async function loadMore() {
    const last = rows?.[rows.length - 1];
    if (!last) return;
    setLoadingMore(true);
    try {
      const next = await rpc<AdminAuditEntry[]>("admin_audit_log", { p_limit: PAGE, p_before: last.id });
      q.setData((prev) => [...(prev ?? []), ...next]);
      setLastPage(next.length);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <Page wide>
      <PageHeader title="Audit log" lede="Every staff action and every user record opened, newest first. Entries cannot be edited or deleted from the app." />

      {q.error ? (
        <ErrorState message={q.error} onRetry={() => void q.reload()} />
      ) : !rows ? (
        <div className="space-y-2" aria-busy="true">
          <span className="sr-only" role="status">Loading audit log</span>
          {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-12" />)}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState icon={<ScrollText className="size-6" aria-hidden />} title="Nothing recorded yet" />
      ) : (
        <>
          <div className={cn(card, "hidden overflow-x-auto md:block")}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line/70 text-xs uppercase tracking-wide text-ink-faint">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Time</th>
                  <th scope="col" className="px-3 py-3 font-medium">Staff member</th>
                  <th scope="col" className="px-3 py-3 font-medium">Action</th>
                  <th scope="col" className="px-3 py-3 font-medium">Target</th>
                  <th scope="col" className="px-3 py-3 font-medium">Details</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id} className="border-b border-line/50 align-top last:border-b-0">
                    <td className="whitespace-nowrap px-4 py-3 text-ink-soft">{dateTime(e.created_at)}</td>
                    <td className="px-3 py-3 text-ink">{e.admin_name || "Former staff member"}</td>
                    <td className="px-3 py-3 font-medium text-ink">{humanize(e.action)}</td>
                    <td className="whitespace-nowrap px-3 py-3"><Target entry={e} /></td>
                    <td className="max-w-xs px-3 py-3 text-xs"><Details details={e.details} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-2 md:hidden">
            {rows.map((e) => (
              <li key={e.id} className={cn(card, "rounded-[1.25rem] p-4 text-sm")}>
                <p className="font-medium text-ink">{humanize(e.action)}</p>
                <p className="mt-0.5 text-xs text-ink-faint">{dateTime(e.created_at)} · {e.admin_name || "Former staff member"}</p>
                <p className="mt-2"><Target entry={e} /></p>
                <div className="mt-2 text-xs"><Details details={e.details} /></div>
              </li>
            ))}
          </ul>

          <div className="mt-5 text-center">
            {mayHaveMore ? (
              <Button variant="outline" loading={loadingMore} onClick={() => void loadMore()}>Load more</Button>
            ) : (
              <p className="text-sm text-ink-faint">That is the whole log.</p>
            )}
          </div>
        </>
      )}
    </Page>
  );
}
