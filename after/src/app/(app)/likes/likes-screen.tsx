"use client";

import * as React from "react";
import Link from "next/link";
import { Tabs } from "radix-ui";
import { BadgeCheck, Heart, HeartHandshake, X } from "lucide-react";
import { toast } from "sonner";
import { useUnread } from "@/components/app/app-shell";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { Avatar, Photo } from "@/components/app/photo";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Page, PageHeader } from "@/components/ui/page";
import { useLikeActions } from "@/components/profile/use-like-actions";
import { errorMessage, timeAgo } from "@/lib/utils";
import type { MatchItem, ReceivedLike } from "@/lib/types";

type TabValue = "likes" | "matches";

export function LikesScreen({ initialTab }: { initialTab: TabValue }) {
  const [tab, setTab] = React.useState<TabValue>(initialTab);
  const { refresh: refreshUnread } = useUnread();
  const { sendLike, sendPass, matchDialog } = useLikeActions();
  const likes = useQuery<ReceivedLike[]>("likes:received", async () => (await rpc<ReceivedLike[] | null>("likes_received")) ?? []);
  const matches = useQuery<MatchItem[]>("likes:matches", async () => (await rpc<MatchItem[] | null>("my_matches")) ?? []);
  const [pending, setPending] = React.useState<string | null>(null);

  function removeLike(likeId: string) {
    likes.setData((prev) => (prev ? prev.filter((l) => l.like_id !== likeId) : prev));
  }

  async function likeBack(item: ReceivedLike) {
    setPending(item.like_id);
    try {
      const result = await sendLike(
        { id: item.profile.id, name: item.profile.display_name, photoPath: item.profile.photo_path },
        { type: "profile" },
        null,
      );
      removeLike(item.like_id);
      if (!result.matched) toast.success("Like sent");
      refreshUnread();
      void matches.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPending(null);
    }
  }

  function pass(item: ReceivedLike) {
    // Optimistic: the card leaves at once and returns to its place if the pass was not saved.
    const index = likes.data?.findIndex((l) => l.like_id === item.like_id) ?? 0;
    removeLike(item.like_id);
    sendPass(item.profile.id).then(
      () => refreshUnread(),
      (err: unknown) => {
        likes.setData((prev) => {
          if (!prev || prev.some((l) => l.like_id === item.like_id)) return prev;
          const next = [...prev];
          next.splice(Math.min(Math.max(index, 0), next.length), 0, item);
          return next;
        });
        toast.error(errorMessage(err));
      },
    );
  }

  const likeCount = likes.data?.length ?? 0;
  const matchCount = matches.data?.length ?? 0;
  const trigger =
    "relative -mb-px flex h-12 items-center gap-2 border-b-2 border-transparent px-1 text-[0.95rem] text-ink-soft transition-colors hover:text-ink data-[state=active]:border-wine data-[state=active]:font-medium data-[state=active]:text-ink";
  const count = "text-sm tabular-nums text-ink-faint";

  return (
    <Page className="max-w-xl">
      <PageHeader title="Likes" lede="Everyone who likes you is shown here in full. Nothing is hidden or locked." />

      <Tabs.Root value={tab} onValueChange={(value) => setTab(value === "matches" ? "matches" : "likes")}>
        <Tabs.List aria-label="Likes and matches" className="mb-6 flex gap-7 border-b border-line/70">
          <Tabs.Trigger value="likes" className={trigger}>
            Likes you
            {likeCount > 0 ? <span className={count}>{likeCount}</span> : null}
          </Tabs.Trigger>
          <Tabs.Trigger value="matches" className={trigger}>
            Matches
            {matchCount > 0 ? <span className={count}>{matchCount}</span> : null}
          </Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content value="likes" className="focus-visible:outline-none">
          {likes.data ? (
            likes.data.length === 0 ? (
              <EmptyState
                icon={<Heart className="size-6" aria-hidden />}
                title="No new likes yet"
                action={
                  <Button asChild>
                    <Link href="/discover">Go to Discover</Link>
                  </Button>
                }
              >
                When someone likes you, you will see who they are and what caught their eye.
              </EmptyState>
            ) : (
              <ul className="space-y-5">
                {likes.data.map((item) => (
                  <li key={item.like_id} className="animate-rise">
                    <LikeCard
                      item={item}
                      busy={pending === item.like_id}
                      disabled={pending !== null}
                      onLikeBack={() => void likeBack(item)}
                      onPass={() => pass(item)}
                    />
                  </li>
                ))}
              </ul>
            )
          ) : likes.error ? (
            <ErrorState message={likes.error} onRetry={() => void likes.reload()} />
          ) : (
            <div role="status" aria-label="Loading likes" className="space-y-5">
              <Skeleton className="h-56 w-full rounded-card" />
              <Skeleton className="h-56 w-full rounded-card" />
            </div>
          )}
        </Tabs.Content>

        <Tabs.Content value="matches" className="focus-visible:outline-none">
          {matches.data ? (
            matches.data.length === 0 ? (
              <EmptyState
                icon={<HeartHandshake className="size-6" aria-hidden />}
                title="No matches yet"
                action={
                  <Button asChild>
                    <Link href="/discover">Go to Discover</Link>
                  </Button>
                }
              >
                When you and someone else like each other, they appear here and you can start talking.
              </EmptyState>
            ) : (
              <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3">
                {matches.data.map((item) => (
                  <li key={item.match_id}>
                    <MatchTile item={item} />
                  </li>
                ))}
              </ul>
            )
          ) : matches.error ? (
            <ErrorState message={matches.error} onRetry={() => void matches.reload()} />
          ) : (
            <div role="status" aria-label="Loading matches" className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Skeleton className="aspect-[4/5] w-full rounded-card" />
              <Skeleton className="aspect-[4/5] w-full rounded-card" />
            </div>
          )}
        </Tabs.Content>
      </Tabs.Root>

      {matchDialog}
    </Page>
  );
}

function likedWhat(item: ReceivedLike): string {
  switch (item.target_type) {
    case "photo":
      return "Liked your photo";
    case "prompt":
      return "Liked your answer";
    case "ad":
      return "Is interested in your personal ad";
    default:
      return "Liked your profile";
  }
}

interface LikeCardProps {
  item: ReceivedLike;
  busy: boolean;
  disabled: boolean;
  onLikeBack: () => void;
  onPass: () => void;
}

function LikeCard({ item, busy, disabled, onLikeBack, onPass }: LikeCardProps) {
  const { profile } = item;
  const name = profile.display_name?.trim() || "Someone";
  const details = [profile.city, profile.profession].filter((v): v is string => Boolean(v));

  return (
    <article className="rounded-card border border-line/70 bg-paper p-5 shadow-card sm:p-6">
      <Link
        href={`/profile/${profile.id}`}
        aria-label={`View ${name}’s profile`}
        className="-m-2 flex items-center gap-4 rounded-2xl p-2 hover:bg-sand/50"
      >
        <Avatar path={profile.photo_path} name={profile.display_name} size="lg" className="size-20" />
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-[1.7rem] leading-tight">
            <span className="truncate">
              {name}
              {profile.age !== null ? <span className="font-normal">, {profile.age}</span> : null}
            </span>
            {profile.is_verified ? (
              <span role="img" aria-label="Photo verified" title="Photo verified" className="shrink-0">
                <BadgeCheck className="size-5 text-brass" strokeWidth={1.8} aria-hidden />
              </span>
            ) : null}
          </h2>
          {details.length > 0 ? <p className="mt-0.5 truncate text-sm text-ink-soft">{details.join(" · ")}</p> : null}
          <p className="mt-1 text-xs text-ink-faint">{timeAgo(item.created_at)}</p>
        </div>
      </Link>

      <div className="mt-5 flex items-start gap-4 border-t border-line/70 pt-5">
        {item.target_type === "photo" && item.context ? (
          <Photo path={item.context} alt="Your photo that they liked" className="aspect-[4/5] w-16 shrink-0 rounded-xl" />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm text-wine-deep">
            <Heart className="size-3.5 shrink-0 fill-current" aria-hidden />
            {likedWhat(item)}
          </p>
          {item.target_type !== "photo" && item.context ? (
            <p className="mt-1 text-sm text-ink-soft">
              {item.target_type === "ad" ? "Ad: " : null}
              {item.context}
            </p>
          ) : null}
          {item.comment ? (
            <blockquote className="display mt-2.5 whitespace-pre-line break-words text-xl leading-snug">
              “{item.comment}”
            </blockquote>
          ) : null}
        </div>
      </div>

      <div className="mt-5 flex gap-2.5">
        <Button variant="outline" className="flex-1 gap-2" disabled={disabled} onClick={onPass} aria-label={`Pass on ${name}`}>
          <X className="size-4" aria-hidden />
          Pass
        </Button>
        <Button className="flex-[1.4] gap-2" loading={busy} disabled={disabled} onClick={onLikeBack} aria-label={`Like back (${name})`}>
          {busy ? null : <Heart className="size-4" aria-hidden />}
          Like back
        </Button>
      </div>
    </article>
  );
}

function MatchTile({ item }: { item: MatchItem }) {
  const { profile } = item;
  const name = profile.display_name?.trim() || "Your match";
  const href = item.conversation_id ? `/messages/${item.conversation_id}` : `/profile/${profile.id}`;
  const isNew = !item.has_messages;
  return (
    <Link
      href={href}
      aria-label={isNew ? `${name}, new match. Open the conversation` : `${name}. Open the conversation`}
      className="group block rounded-card"
    >
      <div className="relative">
        {profile.photo_path ? (
          <Photo
            path={profile.photo_path}
            alt={`${name}’s photo`}
            className="aspect-[4/5] w-full rounded-card"
            imgClassName="transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div aria-hidden className="display grid aspect-[4/5] w-full place-items-center rounded-card bg-blush text-5xl text-wine-deep">
            {name[0]?.toUpperCase()}
          </div>
        )}
        {isNew ? (
          <span className="absolute left-3 top-3 rounded-full bg-wine px-2.5 py-1 text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-paper">
            New
          </span>
        ) : null}
      </div>
      <p className="display mt-2.5 flex items-center gap-1.5 px-1 text-xl leading-tight">
        <span className="truncate">
          {name}
          {profile.age !== null ? <span className="font-normal">, {profile.age}</span> : null}
        </span>
        {profile.is_verified ? <BadgeCheck className="size-4 shrink-0 text-brass" strokeWidth={1.8} aria-hidden /> : null}
      </p>
      <p className="px-1 text-sm text-ink-soft">{isNew ? "Say hello" : (profile.city ?? "Keep talking")}</p>
    </Link>
  );
}
