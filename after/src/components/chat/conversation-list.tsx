"use client";

import * as React from "react";
import Link from "next/link";
import { BadgeCheck, ChevronRight, Heart, MessageCircle } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn, timeAgo } from "@/lib/utils";
import type { ConversationItem, MatchItem } from "@/lib/types";
import { useMe } from "@/components/app/auth-provider";
import { useUnread } from "@/components/app/app-shell";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { Avatar } from "@/components/app/photo";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Page, PageHeader } from "@/components/ui/page";

const RELOAD_DEBOUNCE_MS = 500;

interface Inbox {
  matches: MatchItem[];
  conversations: ConversationItem[];
}

function preview(item: ConversationItem, me: string): string {
  const last = item.last_message;
  if (!last) return "";
  const what = last.deleted
    ? "Message deleted"
    : last.kind === "image"
      ? "Photo"
      : last.kind === "voice"
        ? "Voice note"
        : (last.body ?? "");
  return last.sender_id === me ? `You: ${what}` : what;
}

export function ConversationList() {
  const { user } = useMe();
  const { counts, refresh: refreshUnread } = useUnread();
  const { data, error, loading, reload } = useQuery<Inbox>("inbox", async () => {
    const [matches, conversations] = await Promise.all([
      rpc<MatchItem[]>("my_matches"),
      rpc<ConversationItem[]>("my_conversations"),
    ]);
    return { matches: matches ?? [], conversations: conversations ?? [] };
  });

  // Live updates. Row Level Security limits the events to conversations this person is in.
  React.useEffect(() => {
    const supabase = supabaseBrowser();
    let timer: number | null = null;
    const schedule = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        void reload();
        refreshUnread();
      }, RELOAD_DEBOUNCE_MS);
    };
    const channel = supabase
      .channel(`inbox:${user.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, schedule)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, schedule)
      .subscribe();
    const onReturn = () => {
      if (document.visibilityState === "visible") schedule();
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("online", onReturn);
    return () => {
      if (timer) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("online", onReturn);
      void supabase.removeChannel(channel);
    };
  }, [user.id, reload, refreshUnread]);

  const newMatches = (data?.matches ?? []).filter((m) => !m.has_messages);
  const conversations = (data?.conversations ?? []).filter((c) => c.last_message !== null);

  return (
    <Page>
      <PageHeader title="Messages" />

      <Link
        href="/likes"
        className="mb-6 flex min-h-14 items-center gap-3 rounded-card border border-line/70 bg-paper px-4 py-3 transition-colors hover:border-ink-faint"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-blush/70 text-wine">
          <Heart className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">See who likes you</span>
          {counts.likes > 0 ? (
            <span className="block text-sm text-ink-soft">
              {counts.likes === 1 ? "1 person is waiting" : `${counts.likes} people are waiting`}
            </span>
          ) : null}
        </span>
        <ChevronRight className="size-5 shrink-0 text-ink-faint" aria-hidden />
      </Link>

      {error && !data ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : !data ? (
        <div aria-busy="true" aria-label="Loading conversations">
          {loading ? <span className="sr-only" role="status">Loading conversations</span> : null}
          <ul className="space-y-1">
            {[0, 1, 2, 3, 4].map((i) => (
              <li key={i} className="flex items-center gap-3 px-1 py-3">
                <Skeleton className="size-12 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3.5 w-2/3" />
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : newMatches.length === 0 && conversations.length === 0 ? (
        <EmptyState
          icon={<MessageCircle className="size-6" aria-hidden />}
          title="No conversations yet"
          action={
            <Button asChild>
              <Link href="/discover">Go to Discover</Link>
            </Button>
          }
        >
          When a like is mutual, you can talk here.
        </EmptyState>
      ) : (
        <>
          {newMatches.length > 0 ? (
            <section aria-labelledby="new-matches" className="mb-7">
              <h2 id="new-matches" className="text-xl">New matches</h2>
              <ul className="-mx-5 mt-3 flex gap-1 overflow-x-auto px-4 pb-2 sm:-mx-8 sm:px-7">
                {newMatches.map((m) => (
                  <li key={m.match_id} className="shrink-0">
                    <Link
                      href={m.conversation_id ? `/messages/${m.conversation_id}` : `/profile/${m.profile.id}`}
                      className="flex w-[4.75rem] flex-col items-center gap-1.5 rounded-2xl px-1 py-2 hover:bg-sand/70"
                    >
                      <span className="rounded-full p-0.5 ring-2 ring-wine">
                        <Avatar path={m.profile.photo_path} name={m.profile.display_name} size="lg" className="size-14 text-lg" />
                      </span>
                      <span className="w-full truncate text-center text-sm">{m.profile.display_name ?? "Member"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {conversations.length > 0 ? (
            <section aria-labelledby="conversations">
              <h2 id="conversations" className="text-xl">Conversations</h2>
              <ul className="mt-2 divide-y divide-line/60">
                {conversations.map((c) => {
                  const unread = c.unread_count > 0;
                  const name = c.profile.display_name ?? "Member";
                  return (
                    <li key={c.conversation_id}>
                      <Link
                        href={`/messages/${c.conversation_id}`}
                        className="-mx-2 flex min-h-[4.5rem] items-center gap-3 rounded-2xl px-2 py-3 transition-colors hover:bg-sand/60"
                      >
                        <Avatar path={c.profile.photo_path} name={c.profile.display_name} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className={cn("truncate", unread ? "font-semibold" : "font-medium")}>{name}</span>
                            {c.profile.is_verified ? (
                              <>
                                <BadgeCheck className="size-4 shrink-0 text-wine" aria-hidden />
                                <span className="sr-only">Verified</span>
                              </>
                            ) : null}
                          </span>
                          <span
                            className={cn(
                              "block truncate text-sm",
                              unread ? "font-medium text-ink" : "text-ink-soft",
                              c.last_message?.deleted && "italic",
                            )}
                          >
                            {preview(c, user.id)}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1.5">
                          <time dateTime={c.sort_ts} className={cn("text-xs", unread ? "text-wine" : "text-ink-faint")}>
                            {timeAgo(c.last_message?.created_at ?? c.sort_ts)}
                          </time>
                          {unread ? (
                            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-wine px-1.5 text-[0.7rem] font-semibold leading-none text-paper">
                              {c.unread_count > 99 ? "99+" : c.unread_count}
                              <span className="sr-only"> unread</span>
                            </span>
                          ) : null}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </Page>
  );
}
