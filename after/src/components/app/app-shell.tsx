"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Compass, Heart, MessageCircle, ScrollText, Settings, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useAuth } from "@/components/app/auth-provider";
import { Wordmark } from "@/components/app/wordmark";
import { PageSpinner, ErrorState } from "@/components/ui/feedback";
import { rpc } from "@/components/app/use-rpc";
import { cn } from "@/lib/utils";
import type { UnreadCounts } from "@/lib/types";

const NAV = [
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/ads", label: "Personal Ads", short: "Ads", icon: ScrollText },
  { href: "/chemistry", label: "Chemistry", icon: Sparkles },
  { href: "/messages", label: "Messages", icon: MessageCircle },
  { href: "/me", label: "Profile", icon: UserRound },
] as const;

const UnreadContext = React.createContext<{ counts: UnreadCounts; refresh: () => void }>({
  counts: { messages: 0, notifications: 0, likes: 0 },
  refresh: () => undefined,
});
export const useUnread = () => React.useContext(UnreadContext);

function isActive(pathname: string, href: string): boolean {
  if (href === "/me") return pathname === "/me" || pathname.startsWith("/me/") || pathname.startsWith("/settings");
  if (href === "/messages") return pathname.startsWith("/messages") || pathname.startsWith("/likes");
  return pathname === href || pathname.startsWith(href + "/");
}

function Badge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "grid h-[1.15rem] min-w-[1.15rem] place-items-center rounded-full bg-wine px-1 text-[0.68rem] font-semibold leading-none text-paper",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
      <span className="sr-only"> unread</span>
    </span>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { loading, user, profile, error, refresh } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [counts, setCounts] = React.useState<UnreadCounts>({ messages: 0, notifications: 0, likes: 0 });

  const onboarding = pathname.startsWith("/onboarding");
  const inChat = /^\/messages\/[^/]+/.test(pathname);
  const isAdminArea = pathname.startsWith("/admin");
  const blocked = profile?.status === "suspended" || profile?.status === "banned";
  const needsOnboarding = Boolean(profile) && !profile?.onboarding_completed_at;
  const ready = Boolean(user && profile) && !blocked && (onboarding || !needsOnboarding);

  const refreshCounts = React.useCallback(() => {
    void rpc<UnreadCounts>("unread_counts")
      .then((c) => setCounts({ messages: Number(c.messages), notifications: Number(c.notifications), likes: Number(c.likes) }))
      .catch(() => undefined);
  }, []);

  // Route guards. The database enforces all of this as well; this is only navigation.
  React.useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    } else if (blocked) {
      router.replace("/suspended");
    } else if (needsOnboarding && !onboarding) {
      router.replace("/onboarding");
    } else if (!needsOnboarding && onboarding && profile) {
      router.replace("/discover");
    }
  }, [loading, user, blocked, needsOnboarding, onboarding, pathname, profile, router]);

  // Presence, unread counts and live notifications.
  const pathRef = React.useRef(pathname);
  React.useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  React.useEffect(() => {
    if (!ready || onboarding || !user) return;
    const supabase = supabaseBrowser();
    void supabase.rpc("touch_last_active");
    refreshCounts();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshCounts();
    }, 45_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        refreshCounts();
        void supabase.rpc("touch_last_active");
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    const channel = supabase
      .channel(`notifications:${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        (payload) => {
          refreshCounts();
          const row = payload.new as { type?: string; entity_id?: string; data?: { conversation_id?: string } };
          const here = pathRef.current;
          if (row.type === "match") {
            const conv = row.data?.conversation_id;
            toast("You have a new match", {
              action: conv ? { label: "Say hello", onClick: () => router.push(`/messages/${conv}`) } : undefined,
            });
          } else if (row.type === "message" && row.entity_id && here !== `/messages/${row.entity_id}`) {
            toast("New message", { action: { label: "Open", onClick: () => router.push(`/messages/${row.entity_id}`) } });
          } else if (row.type === "like" || row.type === "ad_interest") {
            toast(row.type === "like" ? "Someone likes you" : "Someone is interested in your ad", {
              action: { label: "See who", onClick: () => router.push("/likes") },
            });
          }
        },
      )
      .subscribe();

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [ready, onboarding, user, refreshCounts, router]);

  const unread = React.useMemo(() => ({ counts, refresh: refreshCounts }), [counts, refreshCounts]);

  if (error && !profile) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <ErrorState title="We could not load your account" message={error} onRetry={() => void refresh()} />
      </div>
    );
  }
  if (loading || !ready) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <PageSpinner label="Loading your account" />
      </div>
    );
  }
  if (onboarding) {
    return <div className="min-h-dvh">{children}</div>;
  }

  const badgeFor = (href: string) => (href === "/messages" ? counts.messages : 0);
  const isStaff = profile?.role === "admin" || profile?.role === "moderator";

  return (
    <UnreadContext.Provider value={unread}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">
        Skip to content
      </a>
      <div className="min-h-dvh lg:pl-64">
        {/* Desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line/70 bg-paper px-5 py-7 lg:flex">
          <Wordmark href="/discover" />
          <nav aria-label="Main" className="mt-10 flex flex-1 flex-col gap-1">
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = isActive(pathname, href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-12 items-center gap-3 rounded-full px-4 text-[0.95rem] transition-colors",
                    active ? "bg-wine text-paper" : "text-ink hover:bg-sand",
                  )}
                >
                  <Icon className="size-5" strokeWidth={1.6} aria-hidden />
                  <span className="flex-1">{label}</span>
                  <Badge count={badgeFor(href)} className={active ? "bg-paper text-wine" : undefined} />
                </Link>
              );
            })}
            <div className="my-4 border-t border-line/70" />
            <SideLink href="/likes" label="Likes you" icon={Heart} count={counts.likes} pathname={pathname} />
            <SideLink href="/notifications" label="Notifications" icon={Bell} count={counts.notifications} pathname={pathname} />
            <SideLink href="/settings" label="Settings" icon={Settings} count={0} pathname={pathname} />
            {isStaff ? <SideLink href="/admin" label="Admin" icon={ShieldCheck} count={0} pathname={pathname} /> : null}
          </nav>
          <p className="text-xs leading-relaxed text-ink-faint">Private dating. Real chemistry. Your terms.</p>
        </aside>

        {/* Mobile top bar */}
        {!inChat ? (
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line/60 bg-ivory/90 px-4 backdrop-blur safe-top lg:hidden">
            <Wordmark href="/discover" size="sm" />
            <div className="flex items-center">
              {isStaff ? <TopLink href="/admin" label="Admin" icon={ShieldCheck} count={0} /> : null}
              <TopLink href="/likes" label="Likes you" icon={Heart} count={counts.likes} />
              <TopLink href="/notifications" label="Notifications" icon={Bell} count={counts.notifications} />
            </div>
          </header>
        ) : null}

        <main id="main" className={cn(!inChat && !isAdminArea && "pb-24 lg:pb-0", isAdminArea && "pb-24 lg:pb-0")}>
          {children}
        </main>

        {/* Mobile bottom navigation */}
        {!inChat ? (
          <nav
            aria-label="Main"
            className="fixed inset-x-0 bottom-0 z-30 border-t border-line/70 bg-paper/95 backdrop-blur safe-bottom lg:hidden"
          >
            <ul className="mx-auto grid max-w-lg grid-cols-5">
              {NAV.map((item) => {
                const { href, label, icon: Icon } = item;
                const active = isActive(pathname, href);
                const count = badgeFor(href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex h-16 flex-col items-center justify-center gap-1 text-[0.7rem]",
                        active ? "text-wine" : "text-ink-soft",
                      )}
                    >
                      <span className="relative">
                        <Icon className="size-6" strokeWidth={active ? 2 : 1.5} aria-hidden />
                        <Badge count={count} className="absolute -right-2.5 -top-1.5" />
                      </span>
                      <span className={cn(active && "font-semibold")}>{"short" in item ? item.short : label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null}
      </div>
    </UnreadContext.Provider>
  );
}

function SideLink({
  href, label, icon: Icon, count, pathname,
}: { href: string; label: string; icon: typeof Bell; count: number; pathname: string }) {
  const active = pathname === href || pathname.startsWith(href + "/");
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-11 items-center gap-3 rounded-full px-4 text-sm transition-colors",
        active ? "bg-sand text-ink" : "text-ink-soft hover:bg-sand hover:text-ink",
      )}
    >
      <Icon className="size-[1.15rem]" strokeWidth={1.6} aria-hidden />
      <span className="flex-1">{label}</span>
      <Badge count={count} />
    </Link>
  );
}

function TopLink({ href, label, icon: Icon, count }: { href: string; label: string; icon: typeof Bell; count: number }) {
  return (
    <Link href={href} aria-label={count > 0 ? `${label}, ${count} new` : label} className="relative grid size-11 place-items-center rounded-full text-ink hover:bg-sand">
      <Icon className="size-[1.35rem]" strokeWidth={1.6} aria-hidden />
      {count > 0 ? <span aria-hidden className="absolute right-2 top-2 size-2.5 rounded-full border-2 border-ivory bg-wine" /> : null}
    </Link>
  );
}
