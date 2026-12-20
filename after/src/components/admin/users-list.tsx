"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, Users } from "lucide-react";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { Avatar } from "@/components/app/photo";
import { card, StatusChip, VerifiedMark } from "@/components/admin/shared";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/field";
import { Page, PageHeader } from "@/components/ui/page";
import { ACCOUNT_STATUSES } from "@/lib/constants";
import type { AdminUserRow } from "@/lib/types";
import { cn, formatDate, timeAgo } from "@/lib/utils";

const PAGE = 30;

function ReportsCount({ n }: { n: number }) {
  return n > 0 ? <Chip tone="danger">{n} open</Chip> : <span className="text-ink-faint">None</span>;
}

export function UsersList() {
  const router = useRouter();
  const [input, setInput] = React.useState("");
  const [filter, setFilter] = React.useState({ query: "", status: "", offset: 0 });

  // Debounce typing; the state change happens inside the timer callback.
  React.useEffect(() => {
    const t = window.setTimeout(() => {
      const query = input.trim();
      setFilter((f) => (f.query === query ? f : { ...f, query, offset: 0 }));
    }, 350);
    return () => window.clearTimeout(t);
  }, [input]);

  const q = useQuery<AdminUserRow[]>(
    `admin:users:${filter.query}:${filter.status}:${filter.offset}`,
    // One extra row tells us whether there is a next page.
    () => rpc<AdminUserRow[]>("admin_search_users", {
      p_query: filter.query || null, p_status: filter.status || null, p_limit: PAGE + 1, p_offset: filter.offset,
    }),
  );
  const rows = q.data ? q.data.slice(0, PAGE) : null;
  const hasNext = (q.data?.length ?? 0) > PAGE;
  const hasPrev = filter.offset > 0;

  return (
    <Page wide>
      <PageHeader title="Users" lede="Search by name, city, email address or exact account id. Newest accounts first." />

      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_14rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-faint" aria-hidden />
          <Input
            type="search" aria-label="Search users" placeholder="Name, city, email or id"
            value={input} onChange={(e) => setInput(e.target.value)} className="pl-11" autoComplete="off"
          />
        </div>
        <Select aria-label="Filter by status" value={filter.status}
          onChange={(e) => setFilter((f) => ({ ...f, status: e.target.value, offset: 0 }))}>
          <option value="">Any status</option>
          {ACCOUNT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </Select>
      </div>

      {q.error ? (
        <ErrorState message={q.error} onRetry={() => void q.reload()} />
      ) : !rows ? (
        <div className="space-y-2" aria-busy="true">
          <span className="sr-only" role="status">Loading users</span>
          {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-16" />)}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState icon={<Users className="size-6" aria-hidden />} title={hasPrev ? "No more accounts" : "No accounts match"}>
          {filter.query || filter.status ? "Try a different search or clear the status filter." : "Nobody has registered yet."}
        </EmptyState>
      ) : (
        <>
          {/* Desktop table */}
          <div className={cn(card, "hidden overflow-x-auto md:block")}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line/70 text-xs uppercase tracking-wide text-ink-faint">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Person</th>
                  <th scope="col" className="px-3 py-3 font-medium">Email</th>
                  <th scope="col" className="px-3 py-3 font-medium">Status</th>
                  <th scope="col" className="px-3 py-3 font-medium">Joined</th>
                  <th scope="col" className="px-3 py-3 font-medium">Last active</th>
                  <th scope="col" className="px-3 py-3 font-medium">Open reports</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id} onClick={() => router.push(`/admin/users/${u.id}`)}
                    className="cursor-pointer border-b border-line/50 last:border-b-0 hover:bg-ivory/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar path={u.photo_path} name={u.display_name} size="sm" />
                        <div className="min-w-0">
                          <Link href={`/admin/users/${u.id}`} onClick={(e) => e.stopPropagation()}
                            className="block max-w-[14rem] truncate font-medium text-ink hover:underline">
                            {u.display_name || "No name yet"}{u.age != null ? <span className="font-normal text-ink-soft">, {u.age}</span> : null}
                          </Link>
                          <span className="flex items-center gap-2 text-xs text-ink-soft">
                            {u.city || "No city"}
                            <VerifiedMark verified={u.is_verified} />
                            {!u.completed ? <span>· Profile incomplete</span> : null}
                            {u.role !== "user" ? <span>· {u.role}</span> : null}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-[14rem] truncate px-3 py-3 text-ink-soft">{u.email || "–"}</td>
                    <td className="px-3 py-3"><StatusChip status={u.status} /></td>
                    <td className="whitespace-nowrap px-3 py-3 text-ink-soft">{formatDate(u.created_at)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-ink-soft">{u.last_active_at ? timeAgo(u.last_active_at) : "Never"}</td>
                    <td className="px-3 py-3"><ReportsCount n={u.open_reports} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone cards */}
          <ul className="space-y-2 md:hidden">
            {rows.map((u) => (
              <li key={u.id}>
                <Link href={`/admin/users/${u.id}`} className={cn(card, "block rounded-[1.25rem] p-4 hover:border-ink-faint")}>
                  <div className="flex items-center gap-3">
                    <Avatar path={u.photo_path} name={u.display_name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink">
                        {u.display_name || "No name yet"}{u.age != null ? <span className="font-normal text-ink-soft">, {u.age}</span> : null}
                      </p>
                      <p className="truncate text-sm text-ink-soft">{u.city || "No city"}</p>
                      <p className="truncate text-sm text-ink-soft">{u.email || "No email"}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <StatusChip status={u.status} />
                    <VerifiedMark verified={u.is_verified} />
                    {u.open_reports > 0 ? <Chip tone="danger">{u.open_reports} open {u.open_reports === 1 ? "report" : "reports"}</Chip> : null}
                    {!u.completed ? <Chip>Profile incomplete</Chip> : null}
                    {u.role !== "user" ? <Chip tone="wine">{u.role}</Chip> : null}
                  </div>
                  <p className="mt-2 text-xs text-ink-faint">
                    Joined {formatDate(u.created_at)} · {u.last_active_at ? `active ${timeAgo(u.last_active_at)}` : "never active"}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {rows && (hasPrev || hasNext) ? (
        <nav aria-label="Pages" className="mt-5 flex items-center justify-between gap-3">
          <Button variant="outline" size="sm" className="h-11" disabled={!hasPrev}
            onClick={() => setFilter((f) => ({ ...f, offset: Math.max(0, f.offset - PAGE) }))}>Previous</Button>
          <p className="text-sm text-ink-soft tabular-nums">
            {rows.length ? `${filter.offset + 1}–${filter.offset + rows.length}` : ""}
          </p>
          <Button variant="outline" size="sm" className="h-11" disabled={!hasNext}
            onClick={() => setFilter((f) => ({ ...f, offset: f.offset + PAGE }))}>Next</Button>
        </nav>
      ) : null}
    </Page>
  );
}
