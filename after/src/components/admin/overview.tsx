"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, RefreshCw } from "lucide-react";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { BarList, DailyBars } from "@/components/admin/charts";
import { card, humanize, num, pct } from "@/components/admin/shared";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { ACCOUNT_STATUSES, GENDERS, labelFor } from "@/lib/constants";
import type { AdminMetrics } from "@/lib/types";
import { cn } from "@/lib/utils";

function Tile({ label, value, sub, href, attention }: {
  label: string; value: number; sub?: string; href?: string; attention?: boolean;
}) {
  const body = (
    <>
      <p className="text-sm text-ink-soft">{label}</p>
      <p className="display mt-1 text-[2rem] leading-none tabular-nums text-ink">{num(value)}</p>
      {sub ? <p className="mt-1.5 text-xs text-ink-soft">{sub}</p> : null}
      {href ? (
        <p className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-wine">
          {attention ? "Needs attention" : "Open"} <ArrowRight className="size-3.5" aria-hidden />
        </p>
      ) : null}
    </>
  );
  const cls = cn(card, "block rounded-[1.25rem] p-4", attention && "border-wine/40");
  return href ? <Link href={href} className={cn(cls, "hover:border-ink-faint")}>{body}</Link> : <div className={cls}>{body}</div>;
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 font-sans text-sm font-semibold uppercase tracking-wide text-ink-soft">{title}</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{children}</div>
    </section>
  );
}

export function Overview() {
  const q = useQuery<AdminMetrics>("admin:metrics", () => rpc<AdminMetrics>("admin_metrics"));
  const m = q.data;

  return (
    <Page wide>
      <PageHeader
        title="Overview"
        lede="Live counts from the database. Nothing here is sampled or estimated."
        action={
          <Button variant="outline" size="sm" loading={q.loading && m !== null} onClick={() => void q.reload()}>
            <RefreshCw className="size-4" aria-hidden /> Refresh
          </Button>
        }
      />
      {q.error && !m ? (
        <ErrorState message={q.error} onRetry={() => void q.reload()} />
      ) : !m ? (
        <div aria-busy="true">
          <span className="sr-only" role="status">Loading metrics</span>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="h-24 rounded-[1.25rem]" />)}
          </div>
          <Skeleton className="mt-8 h-72 rounded-card" />
        </div>
      ) : (
        <>
          {q.error ? <p role="alert" className="mb-4 text-sm text-danger">Refresh failed: {q.error}</p> : null}

          <Group title="Growth">
            <Tile label="Total registrations" value={m.total_registrations} />
            <Tile label="Registered today" value={m.registrations_today} />
            <Tile label="Last 7 days" value={m.registrations_7d} sub="New registrations" />
            <Tile label="Last 30 days" value={m.registrations_30d} sub="New registrations" />
          </Group>

          <Group title="Activity">
            <Tile label="Active in the last 24 hours" value={m.active_today} />
            <Tile label="Active in 7 days" value={m.active_7d} />
            <Tile label="Active in 30 days" value={m.active_30d} />
            <Tile label="Completed profiles" value={m.completed_profiles}
              sub={`${pct(m.completed_profiles, m.total_registrations)} of registrations`} />
            <Tile label="Verified profiles" value={m.verified_profiles}
              sub={`${pct(m.verified_profiles, m.total_registrations)} of registrations`} />
          </Group>

          <Group title="Connection">
            <Tile label="Total matches" value={m.total_matches} />
            <Tile label="Active matches" value={m.active_matches} />
            <Tile label="Conversations with messages" value={m.total_conversations} />
            <Tile label="Messages sent" value={m.messages_sent} sub={`${num(m.messages_7d)} in the last 7 days`} />
            <Tile label="Likes sent" value={m.likes_sent} />
          </Group>

          <Group title="Safety">
            <Tile label="Open reports" value={m.reports_open} sub={`${num(m.reports_total)} reports in total`}
              href="/admin/reports" attention={m.reports_open > 0} />
            <Tile label="Ads waiting for review" value={m.ads_pending_review} href="/admin/ads" attention={m.ads_pending_review > 0} />
            <Tile label="Verifications pending" value={m.verifications_pending} href="/admin/verification"
              attention={m.verifications_pending > 0} />
            <Tile label="Suspended or banned accounts" value={m.suspended_accounts} />
          </Group>

          <Group title="Personal Ads">
            <Tile label="Active ads" value={m.active_ads} sub="Approved, switched on and not expired" />
          </Group>

          <div className="mt-8 grid gap-4 lg:grid-cols-2">
            <Section title="Registrations per day" description="Last 30 days." className="lg:col-span-2">
              {m.registrations_by_day.length ? (
                <DailyBars data={m.registrations_by_day} title="Registrations per day, last 30 days" unit="registrations" />
              ) : (
                <EmptyState title="No data yet" className="py-8" />
              )}
            </Section>

            <Section title="Registrations by city" description="Top 15 cities as people typed them, with share of all registrations.">
              {m.cities.length ? (
                <BarList
                  items={m.cities.map((c) => ({ key: c.city, label: c.city, value: c.count }))}
                  shareOf={m.total_registrations}
                  valueLabel="registrations"
                />
              ) : (
                <EmptyState title="No registrations yet" className="py-8" />
              )}
            </Section>

            <div className="space-y-4">
              <Section title="Gender" description="Share of all registrations.">
                {m.genders.length ? (
                  <>
                    <BarList
                      items={m.genders.map((g) => ({
                        key: g.gender,
                        label: g.gender === "not_set" ? "Not set yet" : labelFor(GENDERS, g.gender) || humanize(g.gender),
                        value: g.count,
                      }))}
                      shareOf={m.total_registrations}
                      valueLabel="people"
                    />
                    <p className="mt-4 text-xs text-ink-soft">
                      Gender is self-described. People choose from woman, man, non-binary or another identity, and
                      accounts that have not reached that step are counted as not set.
                    </p>
                  </>
                ) : (
                  <EmptyState title="No registrations yet" className="py-8" />
                )}
              </Section>

              <Section title="Accounts by moderation status">
                {Object.keys(m.accounts_by_status).length ? (
                  <BarList
                    items={[
                      ...ACCOUNT_STATUSES.map((s) => ({ key: s.value, label: s.label, value: m.accounts_by_status[s.value] ?? 0 })),
                      ...Object.entries(m.accounts_by_status)
                        .filter(([k]) => !ACCOUNT_STATUSES.some((s) => s.value === k))
                        .map(([k, v]) => ({ key: k, label: humanize(k), value: v })),
                    ]}
                    shareOf={m.total_registrations}
                    valueLabel="accounts"
                  />
                ) : (
                  <EmptyState title="No accounts yet" className="py-8" />
                )}
              </Section>
            </div>
          </div>
        </>
      )}
    </Page>
  );
}
