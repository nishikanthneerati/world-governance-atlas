"use client";

import * as React from "react";
import Link from "next/link";
import { UserX } from "lucide-react";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { Avatar, Photo } from "@/components/app/photo";
import {
  card, dateTime, Fact, humanize, num, ReasonDialog, StatusChip, VerifiedMark, type ReasonRequest,
} from "@/components/admin/shared";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Page, PageHeader, Section } from "@/components/ui/page";
import {
  ACCOUNT_STATUSES, AD_CATEGORIES, GENDERS, INTENTIONS, REPORT_CATEGORIES, labelFor, type AccountStatus,
} from "@/lib/constants";
import type { AdminUserDetail, PhotoRow } from "@/lib/types";
import { cn, formatDate, timeAgo } from "@/lib/utils";

const STATUS_ACTIONS: ReadonlyArray<{
  value: AccountStatus; button: string; title: string; effect: string; confirm: string; destructive: boolean;
}> = [
  {
    value: "active", button: "Reinstate", title: "Reinstate this account", confirm: "Reinstate account", destructive: false,
    effect: "Restores full access. They can appear in Discover again (subject to their own visibility setting), like, message and post Personal Ads.",
  },
  {
    value: "under_review", button: "Mark under review", title: "Mark as under review", confirm: "Mark under review", destructive: false,
    effect: "Hides them from Discover while you look into it. They can still chat with their existing matches.",
  },
  {
    value: "restricted", button: "Restrict", title: "Restrict this account", confirm: "Restrict account", destructive: true,
    effect: "Hides them from Discover, and they cannot like, message or post Personal Ads.",
  },
  {
    value: "suspended", button: "Suspend", title: "Suspend this account", confirm: "Suspend account", destructive: true,
    effect: "They cannot use AFTER and are hidden from everyone, including their matches, until reinstated.",
  },
  {
    value: "banned", button: "Ban", title: "Ban this account", confirm: "Ban account", destructive: true,
    effect: "Permanent closure. They cannot use AFTER and are hidden from everyone.",
  },
];

function AdStatus({ status }: { status: string }) {
  const tone = status === "approved" ? "ok" : status === "removed" ? "danger" : "warn";
  return <Chip tone={tone}>{status === "pending_review" ? "Waiting for review" : humanize(status)}</Chip>;
}

export function UserDetail({ id }: { id: string }) {
  const q = useQuery<AdminUserDetail | null>(`admin:user:${id}`, () => rpc<AdminUserDetail | null>("admin_get_user", { p_user: id }));
  const [request, setRequest] = React.useState<ReasonRequest | null>(null);
  const d = q.data;

  if (q.error && !d) {
    return <Page wide><PageHeader title="User" back="/admin/users" backLabel="Users" /><ErrorState message={q.error} onRetry={() => void q.reload()} /></Page>;
  }
  if (q.loading && !d) {
    return (
      <Page wide>
        <PageHeader title="User" back="/admin/users" backLabel="Users" />
        <div className="space-y-4" aria-busy="true">
          <span className="sr-only" role="status">Loading account</span>
          <Skeleton className="h-28 rounded-card" />
          <Skeleton className="h-64 rounded-card" />
          <Skeleton className="h-48 rounded-card" />
        </div>
      </Page>
    );
  }
  if (!d) {
    return (
      <Page wide>
        <PageHeader title="User" back="/admin/users" backLabel="Users" />
        <EmptyState icon={<UserX className="size-6" aria-hidden />} title="Account not found">
          It may have been deleted. Deleted accounts leave no profile behind.
        </EmptyState>
      </Page>
    );
  }

  const p = d.profile;
  const name = p.display_name || "No name yet";

  function askStatus(action: (typeof STATUS_ACTIONS)[number]) {
    setRequest({
      title: action.title,
      description: `${action.effect} ${name} is told that their account status changed. Your reason is not sent to them.`,
      label: "Reason",
      required: true,
      confirmLabel: action.confirm,
      destructive: action.destructive,
      successMessage: `${name} is now ${labelFor(ACCOUNT_STATUSES, action.value).toLowerCase()}`,
      run: async (reason) => {
        await rpc<null>("admin_set_user_status", { p_user: id, p_status: action.value, p_reason: reason });
        await q.reload();
      },
    });
  }

  function askRemovePhoto(photo: PhotoRow) {
    setRequest({
      title: "Remove this photo",
      description: `The photo is hidden from everyone and ${name} is told a photo was removed. This cannot be undone from here.`,
      label: "Reason",
      required: true,
      confirmLabel: "Remove photo",
      destructive: true,
      successMessage: "Photo removed",
      run: async (reason) => {
        await rpc<null>("admin_remove_photo", { p_photo: photo.id, p_reason: reason });
        q.setData((prev) => prev && {
          ...prev,
          photos: prev.photos.map((ph) => (ph.id === photo.id ? { ...ph, moderation_status: "removed", is_primary: false } : ph)),
        });
      },
    });
  }

  return (
    <Page wide>
      <PageHeader title={name} back="/admin/users" backLabel="Users" />

      <div className={cn(card, "flex flex-wrap items-center gap-4 p-5")}>
        <Avatar path={d.photos.find((ph) => ph.is_primary && ph.moderation_status === "approved")?.storage_path} name={p.display_name} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="text-ink-soft">
            {d.age != null ? `${d.age} years old` : "Age not given"} · {p.city || "No city"}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusChip status={p.status} />
            <VerifiedMark verified={p.is_verified} />
            {p.role !== "user" ? <Chip tone="wine">Staff: {p.role}</Chip> : null}
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-ink-faint">
        Opening this page is recorded in the audit log, as is every action you take here.
      </p>

      <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-4">
          <Section title="Profile">
            <dl>
              <Fact label="Display name">{p.display_name || "–"}</Fact>
              <Fact label="Age">{d.age ?? "–"}</Fact>
              <Fact label="Date of birth">{p.birth_date ? formatDate(`${p.birth_date}T00:00:00`) : "–"}</Fact>
              <Fact label="Confirmed 18 or over">{p.age_confirmed_at ? formatDate(p.age_confirmed_at) : "No"}</Fact>
              <Fact label="Gender">{labelFor(GENDERS, p.gender) || "–"}</Fact>
              <Fact label="City">{p.city || "–"}</Fact>
              <Fact label="Profession">{p.profession || "–"}</Fact>
              <Fact label="Education">{p.education || "–"}</Fact>
              <Fact label="Looking for">{p.intentions?.length ? p.intentions.map((i) => labelFor(INTENTIONS, i)).join(", ") : "–"}</Fact>
            </dl>
            <p className="mt-2 text-xs text-ink-faint">Date of birth is shown here only so underage reports can be reviewed.</p>
            {p.bio ? (
              <div className="mt-4">
                <h3 className="font-sans text-sm font-medium text-ink-soft">Bio</h3>
                <p className="mt-1 whitespace-pre-wrap break-words text-ink">{p.bio}</p>
              </div>
            ) : null}
          </Section>

          <Section title="Photos" description="Public and private photos, including any already removed by moderation.">
            {d.photos.length === 0 ? (
              <p className="text-sm text-ink-soft">No photos uploaded.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {d.photos.map((ph) => (
                  <li key={ph.id}>
                    <Photo path={ph.storage_path} alt={`${ph.is_private ? "Private" : "Public"} photo of ${name}`}
                      className={cn("aspect-[4/5] rounded-control", ph.moderation_status === "removed" && "opacity-50")} />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Chip tone={ph.is_private ? "wine" : "plain"}>{ph.is_private ? "Private" : "Public"}</Chip>
                      {ph.is_primary ? <Chip>Main</Chip> : null}
                      {ph.moderation_status === "removed" ? <Chip tone="danger">Removed</Chip> : null}
                    </div>
                    {ph.moderation_status !== "removed" ? (
                      <Button variant="dangerOutline" size="sm" className="mt-2 h-11" block onClick={() => askRemovePhoto(ph)}>
                        Remove photo
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Prompts">
            {d.prompts.length === 0 ? (
              <p className="text-sm text-ink-soft">No prompts answered.</p>
            ) : (
              <ul className="space-y-4">
                {d.prompts.map((pr, i) => (
                  <li key={i}>
                    <p className="text-sm text-ink-soft">{pr.prompt}</p>
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-ink">{pr.answer}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Personal Ads">
            {d.ads.length === 0 ? (
              <p className="text-sm text-ink-soft">No ads posted.</p>
            ) : (
              <ul className="space-y-4">
                {d.ads.map((ad) => (
                  <li key={ad.id} className="border-b border-line/50 pb-4 last:border-b-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <AdStatus status={ad.moderation_status} />
                      {!ad.is_active ? <Chip>Switched off</Chip> : null}
                      <span className="text-xs text-ink-faint">
                        {labelFor(AD_CATEGORIES, ad.category)} · {ad.city} · posted {formatDate(ad.created_at)} · expires {formatDate(ad.expires_at)}
                      </span>
                    </div>
                    <p className="mt-2 font-medium text-ink">{ad.title}</p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-soft">{ad.description}</p>
                  </li>
                ))}
              </ul>
            )}
            {d.ads.length ? (
              <p className="mt-4 text-sm"><Link href="/admin/ads" className="text-wine underline underline-offset-4">Moderate ads</Link></p>
            ) : null}
          </Section>

          <Section title="Reports against this person" description={`They have filed ${num(d.reports_filed)} ${d.reports_filed === 1 ? "report" : "reports"} themselves.`}>
            {d.reports_against.length === 0 ? (
              <p className="text-sm text-ink-soft">Nobody has reported this person.</p>
            ) : (
              <>
                <ul className="space-y-3">
                  {d.reports_against.map((r) => (
                    <li key={r.id} className="border-b border-line/50 pb-3 last:border-b-0 last:pb-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Chip tone={r.category === "underage" || r.category === "threats_extortion" ? "danger" : "plain"}>
                          {labelFor(REPORT_CATEGORIES, r.category)}
                        </Chip>
                        <Chip tone={r.status === "open" || r.status === "reviewing" ? "warn" : "plain"}>{humanize(r.status)}</Chip>
                        <span className="text-xs text-ink-faint">About their {r.target_type} · {dateTime(r.created_at)}</span>
                      </div>
                      {r.details ? <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-ink">{r.details}</p> : null}
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-sm">
                  <Link href="/admin/reports" className="text-wine underline underline-offset-4">Open the reports queue</Link>
                </p>
              </>
            )}
          </Section>

          <Section title="Moderation history">
            {d.moderation_history.length === 0 ? (
              <p className="text-sm text-ink-soft">No moderation actions recorded.</p>
            ) : (
              <ol className="relative space-y-5 border-l border-line pl-5">
                {d.moderation_history.map((h, i) => (
                  <li key={i} className="relative">
                    <span aria-hidden className="absolute -left-[1.6rem] top-1.5 size-2.5 rounded-full border-2 border-paper bg-wine" />
                    <p className="text-sm font-medium text-ink">
                      {humanize(h.action)}
                      {h.to_status ? (
                        <span className="font-normal text-ink-soft">
                          {" "}· {labelFor(ACCOUNT_STATUSES, h.from_status) || "–"} to {labelFor(ACCOUNT_STATUSES, h.to_status)}
                        </span>
                      ) : null}
                    </p>
                    {h.reason ? <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-ink">{h.reason}</p> : null}
                    <p className="mt-0.5 text-xs text-ink-faint">{dateTime(h.created_at)} · by {h.admin || "a former staff member"}</p>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>

        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Section title="Change status">
            <p className="text-sm text-ink-soft">Currently <span className="font-medium text-ink">{labelFor(ACCOUNT_STATUSES, p.status).toLowerCase()}</span>. Every change needs a written reason.</p>
            <div className="mt-4 flex flex-col gap-2">
              {STATUS_ACTIONS.map((a) => (
                <Button key={a.value} variant={a.destructive ? "dangerOutline" : "outline"} size="sm" className="h-11"
                  disabled={p.status === a.value} onClick={() => askStatus(a)}>
                  {a.button}{p.status === a.value ? " (current)" : ""}
                </Button>
              ))}
            </div>
            <p className="mt-3 text-xs text-ink-faint">Roles cannot be changed from the app.</p>
          </Section>

          <Section title="Account">
            <dl>
              <Fact label="Email">{d.email || "–"}</Fact>
              <Fact label="Email confirmed">{d.email_confirmed ? "Yes" : "No"}</Fact>
              <Fact label="Phone on file">{d.phone_on_file ? "Yes" : "No"}</Fact>
              <Fact label="Role">{humanize(p.role)}</Fact>
              <Fact label="Joined">{formatDate(p.created_at)}</Fact>
              <Fact label="Last active">{p.last_active_at ? timeAgo(p.last_active_at) : "Never"}</Fact>
              <Fact label="Onboarding complete">{p.onboarding_completed_at ? formatDate(p.onboarding_completed_at) : `No (step ${p.onboarding_step})`}</Fact>
            </dl>
            <p className="mt-3 break-all text-xs text-ink-faint">Id {p.id}</p>
          </Section>

          <Section title="Activity counts">
            <dl>
              <Fact label="Likes sent">{num(d.counts.likes_sent)}</Fact>
              <Fact label="Likes received">{num(d.counts.likes_received)}</Fact>
              <Fact label="Matches">{num(d.counts.matches)}</Fact>
              <Fact label="Messages sent">{num(d.counts.messages_sent)}</Fact>
              <Fact label="Blocked by">{num(d.counts.blocked_by)} {d.counts.blocked_by === 1 ? "person" : "people"}</Fact>
            </dl>
          </Section>
        </div>
      </div>

      <ReasonDialog request={request} onClose={() => setRequest(null)} />
    </Page>
  );
}
