"use client";

import * as React from "react";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { BarList, Sparkline } from "@/components/admin/charts";
import { FilterTabs, num, pct, shortDay } from "@/components/admin/shared";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import { Page, PageHeader, Section } from "@/components/ui/page";
import type { AdminAnalytics } from "@/lib/types";

const FUNNEL = [
  { event: "registration_started", label: "Registration started" },
  { event: "registration_completed", label: "Registration completed" },
  { event: "profile_completed", label: "Profile completed" },
  { event: "first_discovery_session", label: "First Discover session" },
  { event: "like_sent", label: "Sent a like" },
  { event: "match_created", label: "Got a match" },
  { event: "first_message_sent", label: "Sent a first message" },
  { event: "conversation_continued", label: "Conversation continued" },
] as const;

const OTHER = [
  { event: "personal_ad_published", label: "Personal Ad published" },
  { event: "personal_ad_interest", label: "Interest shown in a Personal Ad" },
  { event: "user_returned", label: "Returned to the app" },
  { event: "account_deleted", label: "Account deleted" },
  { event: "pwa_installed", label: "App installed to home screen" },
] as const;

const ALL = [...FUNNEL, ...OTHER];

type Days = "7" | "30" | "90";
const RANGES: ReadonlyArray<{ value: Days; label: string }> = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
];

export function Analytics() {
  const [days, setDays] = React.useState<Days>("30");
  const q = useQuery<AdminAnalytics>(`admin:analytics:${days}`, () => rpc<AdminAnalytics>("admin_analytics", { p_days: Number(days) }));
  const a = q.data;
  const hasEvents = a ? Object.values(a.totals).some((n) => n > 0) : false;

  const funnel = a
    ? FUNNEL.map((step) => {
        const unique = a.unique_users[step.event];
        return { ...step, value: unique ?? a.totals[step.event] ?? 0, basis: unique != null ? "people" : "events" };
      })
    : [];

  return (
    <Page wide>
      <PageHeader title="Analytics" lede="Product events counted over the selected period, ending today." />
      <FilterTabs label="Period" value={days} onChange={setDays} options={RANGES} />

      <div className="mb-5 rounded-control border border-line bg-paper p-4 text-sm text-ink-soft">
        <p className="font-medium text-ink">What is and is not collected</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Only the 13 event names on this page and how often they happen. No message text, names, contact details or locations.</li>
          <li>People who switch off analytics in their settings are not counted at all, so real activity is somewhat higher.</li>
          <li>Registration started is recorded for anonymous visitors, so it is a count of events and has no unique-person figure.</li>
        </ul>
      </div>

      {q.error ? (
        <ErrorState message={q.error} onRetry={() => void q.reload()} />
      ) : !a ? (
        <div className="space-y-4" aria-busy="true">
          <span className="sr-only" role="status">Loading analytics</span>
          <Skeleton className="h-96 rounded-card" />
          <Skeleton className="h-64 rounded-card" />
        </div>
      ) : (
        <div className="space-y-4">
          {!hasEvents ? (
            <p role="status" className="rounded-control border border-line bg-paper p-4 text-sm text-ink-soft">
              No events were recorded in the last {a.days} days. Everything below is zero.
            </p>
          ) : null}

          <Section title="Core funnel" description={`Last ${a.days} days. The percentage is the step compared with the step before it.`}>
            <BarList
              ordered
              items={funnel.map((step, i) => {
                const prev = i > 0 ? funnel[i - 1] : undefined;
                return {
                  key: step.event,
                  label: step.label,
                  value: step.value,
                  note: `${step.basis}${prev ? ` · ${pct(step.value, prev.value)} of previous` : ""}`,
                };
              })}
            />
            <p className="mt-4 text-xs text-ink-soft">
              &ldquo;People&rdquo; counts each person once; &ldquo;events&rdquo; is a raw total, used where no per-person
              figure exists. Each step is counted on its own within the period, not by following the same group of
              people, so a step can exceed the one before it (for example, people who registered earlier and matched
              this week). Read the percentages as a rough guide.
            </p>
          </Section>

          <Section title="Other events" description={`Last ${a.days} days.`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line/70 text-xs uppercase tracking-wide text-ink-faint">
                  <tr>
                    <th scope="col" className="py-2 pr-3 font-medium">Event</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Times</th>
                    <th scope="col" className="py-2 pl-3 text-right font-medium">People</th>
                  </tr>
                </thead>
                <tbody>
                  {OTHER.map((e) => (
                    <tr key={e.event} className="border-b border-line/50 last:border-b-0">
                      <th scope="row" className="py-2.5 pr-3 font-normal text-ink">{e.label}</th>
                      <td className="px-3 py-2.5 text-right tabular-nums text-ink">{num(a.totals[e.event])}</td>
                      <td className="py-2.5 pl-3 text-right tabular-nums text-ink">
                        {a.unique_users[e.event] != null ? num(a.unique_users[e.event]) : "–"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section title="Day by day" description="Events per day (raw totals). The line shows the shape of the period; each row has its own scale.">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line/70 text-xs uppercase tracking-wide text-ink-faint">
                  <tr>
                    <th scope="col" className="py-2 pr-3 font-medium">Event</th>
                    <th scope="col" className="px-3 py-2 font-medium"><span className="sr-only">Trend</span></th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Total</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Busiest day</th>
                    <th scope="col" className="py-2 pl-3 text-right font-medium">Latest day</th>
                  </tr>
                </thead>
                <tbody>
                  {ALL.map((e) => {
                    const series = a.by_day.map((d) => d.events[e.event] ?? 0);
                    const peakIndex = series.reduce((best, v, i) => (v > (series[best] ?? 0) ? i : best), 0);
                    const peak = series[peakIndex] ?? 0;
                    const peakDay = a.by_day[peakIndex]?.day;
                    return (
                      <tr key={e.event} className="border-b border-line/50 last:border-b-0">
                        <th scope="row" className="min-w-40 py-2 pr-3 font-normal text-ink">{e.label}</th>
                        <td className="px-3 py-2"><Sparkline values={series} /></td>
                        <td className="px-3 py-2 text-right tabular-nums text-ink">{num(series.reduce((s, v) => s + v, 0))}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-ink-soft">
                          {peak > 0 && peakDay ? `${num(peak)} on ${shortDay(peakDay)}` : "–"}
                        </td>
                        <td className="py-2 pl-3 text-right tabular-nums text-ink-soft">{num(series[series.length - 1])}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <details className="mt-4">
              <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm text-wine underline underline-offset-4">
                Show every day as a table
              </summary>
              <div className="mt-2 max-h-[28rem] overflow-auto rounded-control border border-line/70">
                <table className="w-max min-w-full text-left text-xs">
                  <thead className="sticky top-0 bg-sand text-ink-soft">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">Day</th>
                      {ALL.map((e) => <th key={e.event} scope="col" className="max-w-28 px-3 py-2 text-right align-bottom font-medium">{e.label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {[...a.by_day].reverse().map((d) => (
                      <tr key={d.day} className="border-t border-line/50">
                        <th scope="row" className="whitespace-nowrap px-3 py-1.5 font-normal text-ink">{shortDay(d.day)}</th>
                        {ALL.map((e) => {
                          const n = d.events[e.event] ?? 0;
                          return <td key={e.event} className={`px-3 py-1.5 text-right tabular-nums ${n ? "text-ink" : "text-ink-faint"}`}>{num(n)}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </Section>
        </div>
      )}
    </Page>
  );
}
