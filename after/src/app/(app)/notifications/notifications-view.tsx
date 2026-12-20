"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, BadgeCheck, Info, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn, errorMessage, timeAgo } from "@/lib/utils";
import type { NotificationItem } from "@/lib/types";
import { useUnread } from "@/components/app/app-shell";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { Avatar } from "@/components/app/photo";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Page, PageHeader } from "@/components/ui/page";

const PAGE_SIZE = 30;

interface Feed {
  items: NotificationItem[];
  hasMore: boolean;
}

interface Rendered {
  text: string;
  href: string | null;
  icon?: "verification" | "moderation" | "system";
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function moderationText(data: Record<string, unknown>): string {
  const adTitle = str(data.ad_removed);
  if (adTitle) return `Your ad "${adTitle}" was removed because it did not follow the community guidelines.`;
  if (data.ad_removed) return "One of your ads was removed because it did not follow the community guidelines.";
  if (data.photo_removed) return "One of your photos was removed because it did not follow the community guidelines.";
  switch (str(data.status)) {
    case "active":
      return "Your account is active again.";
    case "under_review":
      return "Your account is being reviewed by our team.";
    case "restricted":
      return "Some features on your account are restricted for now.";
    case "suspended":
      return "Your account has been suspended.";
    case "banned":
      return "Your account has been closed.";
    default:
      return "There is an update about your account from our moderation team.";
  }
}

function describe(n: NotificationItem): Rendered {
  const actor = n.actor?.display_name ?? "Someone";
  switch (n.type) {
    case "like":
      return { text: `${actor} likes you`, href: "/likes" };
    case "match": {
      const conversation = str(n.data.conversation_id);
      return { text: `You matched with ${actor}`, href: conversation ? `/messages/${conversation}` : "/messages" };
    }
    case "ad_interest": {
      const title = str(n.data.title);
      return { text: title ? `${actor} is interested in your ad "${title}"` : `${actor} is interested in your ad`, href: "/likes" };
    }
    case "photo_request":
      return { text: `${actor} asked to see your private photos`, href: null };
    case "photo_granted":
      return { text: `${actor} shared their private photos with you`, href: n.actor ? `/profile/${n.actor.id}` : null };
    case "message":
      return { text: `New message from ${actor}`, href: n.entity_id ? `/messages/${n.entity_id}` : "/messages" };
    case "verification":
      return {
        text:
          n.data.approved === true
            ? "Your verification was approved. Your profile now shows the verified mark."
            : "Your verification was not approved. You can send a new photo from your profile.",
        href: "/me",
        icon: "verification",
      };
    case "moderation":
      return { text: moderationText(n.data), href: "/guidelines", icon: "moderation" };
    default:
      return { text: str(n.data.message) ?? str(n.data.title) ?? "There is an update from AFTER.", href: null, icon: "system" };
  }
}

async function loadPage(before: string | null): Promise<Feed> {
  const items = (await rpc<NotificationItem[]>("my_notifications", { p_limit: PAGE_SIZE, p_before: before })) ?? [];
  return { items, hasMore: items.length >= PAGE_SIZE };
}

export function NotificationsView() {
  const { refresh: refreshUnread } = useUnread();
  const { data, error, reload, setData } = useQuery<Feed>("notifications", () => loadPage(null));
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  // Opening this page counts as reading everything. Items keep their "new" mark until the next visit.
  const loaded = Boolean(data);
  React.useEffect(() => {
    if (!loaded) return;
    rpc<null>("mark_notifications_read", { p_ids: null }).then(refreshUnread, () => undefined);
  }, [loaded, refreshUnread]);

  const remove = React.useCallback(
    (id: string) => setData((prev) => (prev ? { ...prev, items: prev.items.filter((n) => n.id !== id) } : prev)),
    [setData],
  );

  async function loadMore() {
    const last = data?.items[data.items.length - 1];
    if (!last || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await loadPage(last.created_at);
      setData((prev) => {
        if (!prev) return page;
        const have = new Set(prev.items.map((n) => n.id));
        return { items: [...prev.items, ...page.items.filter((n) => !have.has(n.id))], hasMore: page.hasMore };
      });
      void rpc<null>("mark_notifications_read", { p_ids: null }).then(refreshUnread, () => undefined);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  }

  async function deleteItem(id: string) {
    setBusyId(id);
    try {
      const { error: failure } = await supabaseBrowser().from("notifications").delete().eq("id", id);
      if (failure) throw failure;
      remove(id);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function answerPhotoRequest(n: NotificationItem, grant: boolean) {
    if (!n.actor) return;
    const name = n.actor.display_name ?? "They";
    setBusyId(n.id);
    try {
      await rpc<null>("set_private_photo_access", { p_viewer: n.actor.id, p_grant: grant });
      // The request is answered; the notification has done its job.
      await supabaseBrowser().from("notifications").delete().eq("id", n.id);
      remove(n.id);
      toast.success(grant ? `${name} can now see your private photos` : "Request declined");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Page>
      <PageHeader title="Notifications" />
      {error && !data ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : !data ? (
        <div aria-busy="true">
          <span className="sr-only" role="status">Loading notifications</span>
          <ul className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <li key={i} className="flex items-center gap-3 rounded-card border border-line/70 bg-paper p-4">
                <Skeleton className="size-12 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/4" />
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : data.items.length === 0 ? (
        <EmptyState icon={<Bell className="size-6" aria-hidden />} title="Nothing new">
          Likes, matches and updates about your account appear here.
        </EmptyState>
      ) : (
        <>
          <ul className="space-y-2">
            {data.items.map((n) => {
              const view = describe(n);
              const unread = !n.read_at;
              const busy = busyId === n.id;
              const body = (
                <>
                  {view.icon ? (
                    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-sand text-ink-soft">
                      {view.icon === "verification" ? (
                        <BadgeCheck className="size-5" aria-hidden />
                      ) : view.icon === "moderation" ? (
                        <ShieldAlert className="size-5" aria-hidden />
                      ) : (
                        <Info className="size-5" aria-hidden />
                      )}
                    </span>
                  ) : (
                    <Avatar path={n.actor?.photo_path} name={n.actor?.display_name} />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className={cn("block [overflow-wrap:anywhere]", unread && "font-medium")}>
                      {unread ? <span className="sr-only">New: </span> : null}
                      {view.text}
                    </span>
                    <time dateTime={n.created_at} className="block text-sm text-ink-faint">{timeAgo(n.created_at)}</time>
                  </span>
                  {unread ? <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-wine" /> : null}
                </>
              );
              return (
                <li
                  key={n.id}
                  className={cn(
                    "rounded-card border bg-paper",
                    unread ? "border-wine/30 bg-blush/30" : "border-line/70",
                    busy && "opacity-60",
                  )}
                >
                  <div className="flex items-center gap-1 pr-1">
                    {view.href ? (
                      <Link href={view.href} className="flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-3 rounded-card p-4 hover:bg-sand/40">
                        {body}
                      </Link>
                    ) : (
                      <div className="flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-3 p-4">{body}</div>
                    )}
                    <button
                      type="button"
                      onClick={() => void deleteItem(n.id)}
                      disabled={busy}
                      aria-label={`Remove notification: ${view.text}`}
                      className="grid size-11 shrink-0 place-items-center rounded-full text-ink-faint hover:bg-sand hover:text-ink disabled:opacity-50"
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  </div>
                  {n.type === "photo_request" && n.actor ? (
                    <div className="flex gap-2 px-4 pb-4 sm:pl-[4.75rem]">
                      <Button size="sm" className="h-11" disabled={busy} onClick={() => void answerPhotoRequest(n, true)}>
                        Share
                      </Button>
                      <Button size="sm" variant="outline" className="h-11" disabled={busy} onClick={() => void answerPhotoRequest(n, false)}>
                        Decline
                      </Button>
                      <Button asChild size="sm" variant="quiet" className="h-11">
                        <Link href={`/profile/${n.actor.id}`}>View profile</Link>
                      </Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {data.hasMore ? (
            <div className="mt-6 flex justify-center">
              <Button variant="outline" loading={loadingMore} onClick={() => void loadMore()}>
                Load more
              </Button>
            </div>
          ) : null}
        </>
      )}
    </Page>
  );
}
