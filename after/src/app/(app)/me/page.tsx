"use client";

import * as React from "react";
import Link from "next/link";
import { BadgeCheck, Check, ChevronRight, Circle, Eye, LogOut, Pencil, Settings, ShieldAlert } from "lucide-react";
import { useAuth, useMe } from "@/components/app/auth-provider";
import { Photo } from "@/components/app/photo";
import { useQuery } from "@/components/app/use-rpc";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Skeleton } from "@/components/ui/feedback";
import { Page, Section } from "@/components/ui/page";
import { ensureOk } from "@/components/profile-editor/data";
import { supabaseBrowser } from "@/lib/supabase/client";
import { ageFromBirthDate, cn } from "@/lib/utils";

interface Completeness {
  primaryPath: string | null;
  publicPhotos: number;
  prompts: number;
  interests: number;
  chemistry: number;
}

async function loadCompleteness(userId: string): Promise<Completeness> {
  const supabase = supabaseBrowser();
  const [photos, prompts, interests, chemistry] = await Promise.all([
    supabase
      .from("profile_photos")
      .select("storage_path, is_primary, position")
      .eq("user_id", userId)
      .eq("is_private", false)
      .eq("moderation_status", "approved")
      .order("position"),
    supabase.from("profile_prompts").select("id", { count: "exact", head: true }).eq("user_id", userId),
    supabase.from("user_interests").select("interest_id", { count: "exact", head: true }).eq("user_id", userId),
    supabase.from("chemistry_answers").select("question_id", { count: "exact", head: true }).eq("user_id", userId),
  ]);
  ensureOk(photos);
  ensureOk(prompts);
  ensureOk(interests);
  ensureOk(chemistry);
  const rows = (photos.data ?? []) as Array<{ storage_path: string; is_primary: boolean }>;
  return {
    primaryPath: (rows.find((r) => r.is_primary) ?? rows[0])?.storage_path ?? null,
    publicPhotos: rows.length,
    prompts: prompts.count ?? 0,
    interests: interests.count ?? 0,
    chemistry: chemistry.count ?? 0,
  };
}

export default function MePage() {
  const { user, profile } = useMe();
  const { signOut } = useAuth();
  const query = useQuery<Completeness>(`me:${user.id}`, () => loadCompleteness(user.id));
  const [signingOut, setSigningOut] = React.useState(false);
  const data = query.data;
  const age = profile.birth_date ? ageFromBirthDate(profile.birth_date) : null;

  const checklist = data
    ? [
        { done: data.publicPhotos >= 3, label: "Add at least three photos", detail: `${data.publicPhotos} of 6 added`, href: "/me/edit#photos" },
        { done: Boolean(profile.bio?.trim()), label: "Write a few lines about you", detail: profile.bio?.trim() ? "Done" : "Not written yet", href: "/me/edit#about" },
        { done: data.prompts >= 3, label: "Answer three prompts", detail: `${data.prompts} of 3 answered`, href: "/me/edit#prompts" },
        { done: data.interests >= 3, label: "Choose at least three interests", detail: `${data.interests} chosen`, href: "/me/edit#interests" },
        { done: data.chemistry >= 5, label: "Answer five chemistry questions", detail: `${data.chemistry} answered`, href: "/chemistry" },
      ]
    : [];
  const doneCount = checklist.filter((c) => c.done).length;

  return (
    <Page>
      <h1 className="sr-only">Your profile</h1>

      {profile.status === "under_review" || profile.status === "restricted" ? (
        <div role="status" className="mb-5 flex gap-3 rounded-card border border-warn/30 bg-warn/10 p-5">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden />
          <div>
            <h2 className="text-xl">
              {profile.status === "under_review" ? "Your account is being reviewed" : "Your account is restricted for now"}
            </h2>
            <p className="mt-1.5 text-sm text-ink-soft">
              {profile.status === "under_review"
                ? "A moderator is taking a look at your account, usually because of a report. You do not need to do anything. While the review is open, your profile and Personal Ads are not shown to new people. You can still talk to your existing matches."
                : "A moderator has limited what your account can do while a report is looked into. Your profile and Personal Ads are hidden from new people, and you cannot like people, send messages, or post or respond to Personal Ads for now."}
            </p>
            <p className="mt-2 text-sm text-ink-soft">
              You can still sign in, edit your profile, download your data or delete your account. We will send a notification when
              the review is finished. See the{" "}
              <Link href="/guidelines" className="underline underline-offset-4">community guidelines</Link>.
            </p>
          </div>
        </div>
      ) : null}

      <section className="overflow-hidden rounded-card border border-line/70 bg-paper">
        <div className="flex items-center gap-4 p-5 sm:gap-6 sm:p-6">
          {query.loading && !data ? (
            <Skeleton className="aspect-[4/5] w-28 shrink-0 rounded-2xl sm:w-36" />
          ) : (
            <Photo
              path={data?.primaryPath}
              alt="Your main photo"
              eager
              className="aspect-[4/5] w-28 shrink-0 rounded-2xl sm:w-36"
            />
          )}
          <div className="min-w-0">
            <p className="display break-words text-3xl leading-tight sm:text-4xl">
              {profile.display_name ?? "Your profile"}
              {age !== null ? <span className="text-ink-soft">, {age}</span> : null}
            </p>
            {profile.city ? <p className="mt-1 text-ink-soft">{profile.city}</p> : null}
            <div className="mt-3">
              {profile.is_verified ? (
                <Chip tone="ok"><BadgeCheck className="size-3.5" aria-hidden /> Photo verified</Chip>
              ) : (
                <Link
                  href="/settings/verification"
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-wine underline-offset-4 hover:underline"
                >
                  <BadgeCheck className="size-4" aria-hidden /> Get verified
                </Link>
              )}
            </div>
          </div>
        </div>
        <div className="grid gap-2 border-t border-line/70 p-4 sm:grid-cols-2 sm:p-5">
          <Button asChild>
            <Link href="/me/edit"><Pencil className="size-4" aria-hidden /> Edit profile</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/profile/${user.id}`}><Eye className="size-4" aria-hidden /> Preview as others see it</Link>
          </Button>
        </div>
      </section>

      <Section
        className="mt-5"
        title="Profile completeness"
        description={
          data
            ? doneCount === checklist.length
              ? "Everything is filled in. Fuller profiles get more thoughtful replies."
              : `${doneCount} of ${checklist.length} done. Fuller profiles get more thoughtful replies.`
            : undefined
        }
      >
        {query.error && !data ? (
          <p role="alert" className="text-sm text-danger">
            Your progress did not load.{" "}
            <button type="button" className="underline underline-offset-4" onClick={() => void query.reload()}>Try again</button>
          </p>
        ) : !data ? (
          <div className="space-y-2" role="status" aria-label="Loading your progress">
            {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}
          </div>
        ) : (
          <ul className="-mx-2">
            {checklist.map((item) => (
              <li key={item.label}>
                <Link href={item.href} className="flex min-h-14 items-center gap-3 rounded-control px-2 py-2 hover:bg-sand/60">
                  <span
                    className={cn(
                      "grid size-6 shrink-0 place-items-center rounded-full",
                      item.done ? "bg-ok text-paper" : "text-ink-faint",
                    )}
                  >
                    {item.done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : <Circle className="size-6" strokeWidth={1.25} aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block">
                      {item.label}
                      <span className="sr-only">{item.done ? " (done)" : " (to do)"}</span>
                    </span>
                    <span className="block text-sm text-ink-soft">{item.detail}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-ink-faint" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <Button asChild variant="outline">
          <Link href="/settings"><Settings className="size-4" aria-hidden /> Settings</Link>
        </Button>
        <Button
          variant="ghost"
          loading={signingOut}
          onClick={() => {
            setSigningOut(true);
            void signOut().catch(() => setSigningOut(false));
          }}
        >
          {signingOut ? null : <LogOut className="size-4" aria-hidden />} Sign out
        </Button>
      </div>
    </Page>
  );
}
