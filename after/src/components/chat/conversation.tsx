"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { ArrowDown, ArrowLeft, BadgeCheck, Copy, Flag, Images, ShieldCheck, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { removeFile, uploadBlob, uploadImage } from "@/lib/media";
import { dayLabel, errorMessage } from "@/lib/utils";
import type { ConversationDetail, Message, ReportTarget } from "@/lib/types";
import { useMe } from "@/components/app/auth-provider";
import { useUnread } from "@/components/app/app-shell";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { Avatar, Photo } from "@/components/app/photo";
import { PersonMenu, ReportDialog } from "@/components/app/safety";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Skeleton, Spinner } from "@/components/ui/feedback";
import { Composer, type VoiceClip } from "@/components/chat/composer";
import { MessageRow } from "@/components/chat/message-row";
import { MESSAGE_COLUMNS, PAGE_SIZE, isMessageRow, mergeRows, toItem, type ChatItem, type MergeMode } from "@/components/chat/model";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NEAR_BOTTOM_PX = 140;
const TYPING_VISIBLE_MS = 4000;
const SYNC_MIN_INTERVAL_MS = 3000;

type Draft =
  | { kind: "text"; body: string; path?: undefined }
  | { kind: "image"; file: File; path?: string }
  | { kind: "voice"; clip: VoiceClip; path?: string };

/** Newest page first from the database; returned oldest first. */
async function fetchPage(conversationId: string, before: string | null): Promise<Message[]> {
  let query = supabaseBrowser()
    .from("messages")
    .select(MESSAGE_COLUMNS)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(PAGE_SIZE);
  if (before) query = query.lt("created_at", before);
  const { data, error } = await query;
  if (error) throw new Error(errorMessage(error));
  return ((data ?? []) as unknown as Message[]).slice().reverse();
}

function localKey(): string {
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  return `local-${id}`;
}

/**
 * The chat fills the visible viewport. It follows `visualViewport` so the composer stays directly
 * above the on-screen keyboard on browsers that do not resize the layout viewport for it.
 */
function ChatFrame({ children }: { children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    const vv = window.visualViewport;
    if (!el || !vv) return;
    const apply = () => {
      if (vv.scale > 1.01) {
        el.style.height = "";
        el.style.transform = "";
        return;
      }
      el.style.height = `${vv.height}px`;
      el.style.transform = vv.offsetTop > 0 ? `translateY(${vv.offsetTop}px)` : "";
    };
    apply();
    vv.addEventListener("resize", apply);
    vv.addEventListener("scroll", apply);
    return () => {
      vv.removeEventListener("resize", apply);
      vv.removeEventListener("scroll", apply);
    };
  }, []);
  return (
    <div ref={ref} className="fixed inset-x-0 top-0 z-20 flex h-dvh flex-col bg-ivory lg:left-64">
      {children}
    </div>
  );
}

function BackLink() {
  return (
    <Link
      href="/messages"
      aria-label="Back to messages"
      className="grid size-11 shrink-0 place-items-center rounded-full text-ink hover:bg-sand"
    >
      <ArrowLeft className="size-5" aria-hidden />
    </Link>
  );
}

function BareHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex min-h-14 items-center gap-2 border-b border-line/60 bg-ivory px-2 py-1.5 safe-top sm:px-4">
      <BackLink />
      {children}
    </header>
  );
}

export function Conversation({ id }: { id: string }) {
  const valid = UUID.test(id);
  const query = useQuery(`conversation:${id}`, async () => {
    if (!valid) return { detail: null, rows: [] as Message[] };
    const [detail, rows] = await Promise.all([
      rpc<ConversationDetail | null>("conversation_detail", { p_conversation: id }),
      fetchPage(id, null),
    ]);
    return { detail, rows };
  });

  if (query.error && !query.data) {
    return (
      <ChatFrame>
        <BareHeader />
        <div className="grid flex-1 place-items-center">
          <ErrorState message={query.error} onRetry={() => void query.reload()} />
        </div>
      </ChatFrame>
    );
  }
  if (!query.data) {
    return (
      <ChatFrame>
        <BareHeader>
          <Skeleton className="size-9 rounded-full" />
          <Skeleton className="h-4 w-32" />
        </BareHeader>
        <div className="grid flex-1 place-items-center">
          <Spinner label="Loading conversation" />
        </div>
      </ChatFrame>
    );
  }
  if (!query.data.detail) return <Unavailable />;
  return <ChatRoom key={id} id={id} detail={query.data.detail} initialRows={query.data.rows} />;
}

function Unavailable() {
  return (
    <ChatFrame>
      <BareHeader />
      <div className="grid flex-1 place-items-center">
        <EmptyState
          title="This conversation is no longer available"
          action={
            <Button asChild variant="outline">
              <Link href="/messages">Back to messages</Link>
            </Button>
          }
        >
          It may have ended, or the other person may no longer be on AFTER.
        </EmptyState>
      </div>
    </ChatFrame>
  );
}

function safetyKey(id: string): string {
  return `after:chat-safety:${id}`;
}

function readSafetyDismissed(id: string): boolean {
  try {
    return localStorage.getItem(safetyKey(id)) === "1";
  } catch {
    return false;
  }
}

interface ChatRoomProps {
  id: string;
  detail: ConversationDetail;
  initialRows: Message[];
}

function ChatRoom({ id, detail, initialRows }: ChatRoomProps) {
  const router = useRouter();
  const { user } = useMe();
  const { refresh: refreshUnread } = useUnread();
  const me = user.id;
  const other = detail.profile;
  const name = other.display_name ?? "this person";
  const receipts = detail.read_receipts;

  const [items, setItems] = React.useState<ChatItem[]>(() => initialRows.map(toItem));
  const [hasMore, setHasMore] = React.useState(initialRows.length >= PAGE_SIZE);
  const [loadingEarlier, setLoadingEarlier] = React.useState(false);
  const [gone, setGone] = React.useState(false);
  const [typing, setTyping] = React.useState(false);
  const [readAt, setReadAt] = React.useState<string | null>(null);
  const [newCount, setNewCount] = React.useState(0);
  const [announce, setAnnounce] = React.useState("");
  const [menuFor, setMenuFor] = React.useState<ChatItem | null>(null);
  const [deleteFor, setDeleteFor] = React.useState<ChatItem | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [report, setReport] = React.useState<ReportTarget | null>(null);
  const [viewer, setViewer] = React.useState<string | null>(null);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [shared, setShared] = React.useState(detail.i_shared_private);
  const [shareBusy, setShareBusy] = React.useState(false);
  // This component only mounts in the browser, after the conversation has loaded.
  const [tipDismissed, setTipDismissed] = React.useState(() => readSafetyDismissed(id));

  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const nearBottomRef = React.useRef(true);
  /** How to place the scroll position after the next list change. */
  const anchorRef = React.useRef<"bottom" | { height: number; top: number } | null>(null);
  const itemsRef = React.useRef<ChatItem[]>([]);
  const knownRef = React.useRef<Set<string> | null>(null);
  const draftsRef = React.useRef<Map<string, Draft> | null>(null);
  const chatRef = React.useRef<RealtimeChannel | null>(null);
  const joinedRef = React.useRef(false);
  const droppedRef = React.useRef(false);
  const needsReadRef = React.useRef(true);
  const hasReadRef = React.useRef(false);
  const lastSyncRef = React.useRef(0);
  const typingTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const known = React.useCallback((): Set<string> => {
    knownRef.current ??= new Set(initialRows.map((r) => r.id));
    return knownRef.current;
  }, [initialRows]);

  const drafts = React.useCallback((): Map<string, Draft> => {
    draftsRef.current ??= new Map();
    return draftsRef.current;
  }, []);

  // ---- Scroll position ----------------------------------------------------------------------

  React.useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const anchor = anchorRef.current;
    anchorRef.current = null;
    if (anchor && anchor !== "bottom") {
      // Earlier messages were added above: keep what the person was reading where it was.
      el.scrollTop = el.scrollHeight - anchor.height + anchor.top;
    } else if (anchor === "bottom" || nearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [items]);

  // Stay pinned when the keyboard opens or content changes height, if already at the bottom.
  React.useEffect(() => {
    const el = scrollerRef.current;
    const content = contentRef.current;
    if (!el || !content || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (nearBottomRef.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  function onScroll() {
    const el = scrollerRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    nearBottomRef.current = near;
    if (near && newCount > 0) setNewCount(0);
  }

  function jumpToBottom() {
    const el = scrollerRef.current;
    if (!el) return;
    nearBottomRef.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setNewCount(0);
  }

  // ---- Read receipts ------------------------------------------------------------------------

  const broadcastRead = React.useCallback(() => {
    if (!receipts || !hasReadRef.current || !joinedRef.current) return;
    void chatRef.current?.send({ type: "broadcast", event: "read", payload: { at: new Date().toISOString() } });
  }, [receipts]);

  const markRead = React.useCallback(() => {
    if (!needsReadRef.current || document.visibilityState !== "visible") return;
    needsReadRef.current = false;
    rpc<null>("mark_conversation_read", { p_conversation: id }).then(
      () => {
        hasReadRef.current = true;
        refreshUnread();
        broadcastRead();
      },
      () => {
        needsReadRef.current = true;
      },
    );
  }, [id, refreshUnread, broadcastRead]);

  // ---- Incoming rows ------------------------------------------------------------------------

  const ingest = React.useCallback(
    (rows: Message[], mode: MergeMode) => {
      if (rows.length === 0) return;
      const seen = known();
      const fresh = mode === "update" ? [] : rows.filter((r) => !seen.has(r.id));
      if (mode !== "update") rows.forEach((r) => seen.add(r.id));
      setItems((prev) => mergeRows(prev, rows, mode));
      // A catch-up page with nothing we had before means there is a gap of older messages to load.
      if (mode === "sync" && fresh.length === rows.length && rows.length >= PAGE_SIZE) setHasMore(true);
      const incoming = fresh.filter((r) => r.sender_id !== me);
      if (incoming.length === 0 || mode === "page") return;
      setTyping(false);
      if (!nearBottomRef.current) setNewCount((c) => c + incoming.length);
      const last = incoming[incoming.length - 1]!;
      setAnnounce(
        last.kind === "image"
          ? `${name} sent a photo`
          : last.kind === "voice"
            ? `${name} sent a voice note`
            : `${name}: ${last.body ?? ""}`,
      );
      needsReadRef.current = true;
      markRead();
    },
    [known, me, name, markRead],
  );

  const sync = React.useCallback(async () => {
    const now = Date.now();
    if (now - lastSyncRef.current < SYNC_MIN_INTERVAL_MS) return;
    lastSyncRef.current = now;
    try {
      const rows = await fetchPage(id, null);
      if (rows.length === 0 && known().size > 0) {
        // Messages are readable only while the match is active.
        const still = await rpc<ConversationDetail | null>("conversation_detail", { p_conversation: id });
        if (!still) setGone(true);
        return;
      }
      ingest(rows, "sync");
    } catch {
      // Offline or interrupted: the next focus or reconnect tries again.
    }
  }, [id, ingest, known]);

  // ---- Realtime -----------------------------------------------------------------------------

  React.useEffect(() => {
    const supabase = supabaseBrowser();
    let live = true;

    const onRow = (mode: MergeMode) => (payload: { new: unknown }) => {
      if (isMessageRow(payload.new)) ingest([payload.new], mode);
    };
    const filter = `conversation_id=eq.${id}`;
    const db = supabase
      .channel(`db-chat-${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter }, onRow("insert"))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter }, onRow("update"))
      .subscribe((status) => {
        if (!live) return;
        if (status === "SUBSCRIBED") {
          if (droppedRef.current) {
            droppedRef.current = false;
            void sync();
          }
        } else {
          droppedRef.current = true;
        }
      });

    // Private channel: Realtime checks the RLS policy on realtime.messages before letting us join.
    const chat = supabase.channel(`chat:${id}`, { config: { private: true, broadcast: { self: false } } });
    chat
      .on("broadcast", { event: "typing" }, () => {
        setTyping(true);
        if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
        typingTimerRef.current = window.setTimeout(() => setTyping(false), TYPING_VISIBLE_MS);
      })
      .on("broadcast", { event: "read" }, () => {
        // Use the server's own timestamps rather than the other device's clock.
        const mine = itemsRef.current.filter((m) => !m.local && m.sender_id === me);
        const last = mine[mine.length - 1];
        if (last) setReadAt(last.created_at);
      });
    chatRef.current = chat;
    void supabase.realtime
      .setAuth()
      .catch(() => undefined)
      .then(() => {
        if (!live) return;
        chat.subscribe((status) => {
          if (!live) return;
          joinedRef.current = status === "SUBSCRIBED";
          if (joinedRef.current) broadcastRead();
        });
      });

    return () => {
      live = false;
      joinedRef.current = false;
      chatRef.current = null;
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      void supabase.removeChannel(db);
      void supabase.removeChannel(chat);
    };
  }, [id, me, ingest, sync, broadcastRead]);

  // Mark read on open; catch up whenever the tab comes back (sockets are paused in the background).
  React.useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState !== "visible") return;
      void sync();
      markRead();
    };
    markRead();
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    window.addEventListener("online", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("online", onReturn);
    };
  }, [sync, markRead]);

  const sendTyping = React.useCallback(() => {
    if (joinedRef.current) void chatRef.current?.send({ type: "broadcast", event: "typing", payload: {} });
  }, []);

  // ---- Sending ------------------------------------------------------------------------------

  const attempt = React.useCallback(
    async (key: string) => {
      const draft = drafts().get(key);
      if (!draft) return;
      setItems((prev) => prev.map((m) => (m.key === key ? { ...m, local: { status: "sending" } } : m)));
      try {
        const folder = `${id}/${me}`;
        if (draft.kind !== "text" && !draft.path) {
          const path =
            draft.kind === "image"
              ? await uploadImage("chat-media", folder, draft.file)
              : await uploadBlob("chat-media", folder, draft.clip.blob, draft.clip.ext);
          draft.path = path;
          setItems((prev) => prev.map((m) => (m.key === key ? { ...m, media_path: path } : m)));
        }
        const row = {
          conversation_id: id,
          sender_id: me,
          kind: draft.kind,
          body: draft.kind === "text" ? draft.body : null,
          media_path: draft.kind === "text" ? null : (draft.path ?? null),
          media_duration_ms: draft.kind === "voice" ? draft.clip.durationMs : null,
        };
        const { data, error } = await supabaseBrowser().from("messages").insert(row).select(MESSAGE_COLUMNS).single();
        if (error) throw error;
        const stored = data as unknown as Message;
        drafts().delete(key);
        known().add(stored.id);
        setItems((prev) => mergeRows(prev, [stored], "insert", key));
      } catch (err) {
        const message = errorMessage(err);
        setItems((prev) => prev.map((m) => (m.key === key ? { ...m, local: { status: "failed", error: message } } : m)));
      }
    },
    [drafts, known, id, me],
  );

  const send = React.useCallback(
    (draft: Draft) => {
      const key = localKey();
      drafts().set(key, draft);
      const item: ChatItem = {
        id: key,
        key,
        conversation_id: id,
        sender_id: me,
        kind: draft.kind,
        body: draft.kind === "text" ? draft.body : null,
        media_path: null,
        media_duration_ms: draft.kind === "voice" ? draft.clip.durationMs : null,
        created_at: new Date().toISOString(),
        deleted_at: null,
        local: { status: "sending" },
      };
      anchorRef.current = "bottom";
      nearBottomRef.current = true;
      setNewCount(0);
      setItems((prev) => [...prev, item]);
      void attempt(key);
    },
    [drafts, attempt, id, me],
  );

  const sendText = React.useCallback((body: string) => send({ kind: "text", body }), [send]);
  const sendImage = React.useCallback((file: File) => send({ kind: "image", file }), [send]);
  const sendVoice = React.useCallback((clip: VoiceClip) => send({ kind: "voice", clip }), [send]);
  const retry = React.useCallback((key: string) => void attempt(key), [attempt]);

  const discard = React.useCallback(
    (key: string) => {
      const draft = drafts().get(key);
      if (draft?.path) void removeFile("chat-media", draft.path).catch(() => undefined);
      drafts().delete(key);
      setItems((prev) => prev.filter((m) => m.key !== key));
    },
    [drafts],
  );

  // ---- Actions ------------------------------------------------------------------------------

  async function loadEarlier() {
    const oldest = items.find((m) => !m.local);
    if (!oldest || loadingEarlier) return;
    setLoadingEarlier(true);
    try {
      const rows = await fetchPage(id, oldest.created_at);
      const el = scrollerRef.current;
      if (el) anchorRef.current = { height: el.scrollHeight, top: el.scrollTop };
      const seen = known();
      rows.forEach((r) => seen.add(r.id));
      setItems((prev) => mergeRows(prev, rows, "page"));
      setHasMore(rows.length >= PAGE_SIZE);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoadingEarlier(false);
    }
  }

  async function deleteMessage() {
    const target = deleteFor;
    if (!target) return;
    setDeleting(true);
    try {
      const path = await rpc<string | null>("delete_message", { p_message: target.id });
      if (path) await removeFile("chat-media", path).catch(() => undefined);
      setItems((prev) =>
        prev.map((m) =>
          m.id === target.id && !m.local
            ? { ...m, body: null, media_path: null, media_duration_ms: null, deleted_at: new Date().toISOString() }
            : m,
        ),
      );
      setDeleteFor(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  async function toggleShare() {
    const next = !shared;
    setShareBusy(true);
    try {
      await rpc<null>("set_private_photo_access", { p_viewer: other.id, p_grant: next });
      setShared(next);
      setShareOpen(false);
      toast.success(next ? `${name} can now see your private photos` : "You stopped sharing your private photos");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setShareBusy(false);
    }
  }

  async function copyText(text: string) {
    setMenuFor(null);
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Copying is not available in this browser.");
    }
  }

  function dismissTip() {
    setTipDismissed(true);
    try {
      localStorage.setItem(safetyKey(id), "1");
    } catch {
      // Private browsing: the reminder returns next time, which is fine.
    }
  }

  const openMenu = React.useCallback((item: ChatItem) => setMenuFor(item), []);
  const openImage = React.useCallback((path: string) => setViewer(path), []);
  const leave = React.useCallback(() => router.replace("/messages"), [router]);

  // ---- Derived ------------------------------------------------------------------------------

  const seenKey = React.useMemo(() => {
    if (!receipts) return null;
    let lastMine: ChatItem | null = null;
    for (const m of items) if (!m.local && m.sender_id === me) lastMine = m;
    if (!lastMine) return null;
    const read = Math.max(
      detail.other_last_read_at ? Date.parse(detail.other_last_read_at) : 0,
      readAt ? Date.parse(readAt) : 0,
    );
    return read > 0 && read >= Date.parse(lastMine.created_at) ? lastMine.key : null;
  }, [items, me, receipts, detail.other_last_read_at, readAt]);

  const rows = React.useMemo(() => {
    const out: Array<{ item: ChatItem; day: string | null; grouped: boolean }> = [];
    let prev: ChatItem | null = null;
    let prevDay = "";
    for (const item of items) {
      const day = dayLabel(item.created_at);
      const newDay = day !== prevDay;
      out.push({ item, day: newDay ? day : null, grouped: !newDay && prev?.sender_id === item.sender_id });
      prev = item;
      prevDay = day;
    }
    return out;
  }, [items]);

  if (gone) return <Unavailable />;

  const menuMine = menuFor?.sender_id === me;
  const sheetButton =
    "flex min-h-12 w-full items-center gap-3 rounded-control px-3 text-left text-[0.95rem] hover:bg-sand";

  return (
    <ChatFrame>
      <header className="flex min-h-14 items-center gap-1 border-b border-line/60 bg-ivory px-2 py-1.5 safe-top sm:px-4">
        <BackLink />
        <Link
          href={`/profile/${other.id}`}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-full pr-2 hover:bg-sand/60"
        >
          <Avatar path={other.photo_path} name={other.display_name} size="sm" />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5">
              <span className="truncate font-medium">{other.display_name ?? "Member"}</span>
              {other.is_verified ? (
                <>
                  <BadgeCheck className="size-4 shrink-0 text-wine" aria-hidden />
                  <span className="sr-only">Verified</span>
                </>
              ) : null}
            </span>
            <span aria-live="polite" className="block h-4 text-xs leading-4 text-ink-soft">
              {typing ? "typing…" : ""}
            </span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setShareOpen(true)}
          aria-label={shared ? "Private photos: shared. Change" : "Share my private photos"}
          className="relative grid size-11 shrink-0 place-items-center rounded-full text-ink hover:bg-sand"
        >
          <Images className="size-5" aria-hidden />
          {shared ? <span aria-hidden className="absolute right-2 top-2 size-2.5 rounded-full border-2 border-ivory bg-wine" /> : null}
        </button>
        <PersonMenu
          userId={other.id}
          name={other.display_name}
          matchId={detail.match_id}
          reportTarget={{ type: "conversation", id }}
          onGone={leave}
        />
      </header>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollerRef}
          onScroll={onScroll}
          className="absolute inset-0 overflow-y-auto overscroll-contain px-3 sm:px-6"
        >
          <div ref={contentRef} className="mx-auto flex min-h-full w-full max-w-3xl flex-col pb-3 pt-3">
            {!tipDismissed ? (
              <aside
                aria-label="Safety reminder"
                className="mb-2 flex items-start gap-3 rounded-card border border-line/70 bg-paper px-4 py-3 text-sm text-ink-soft"
              >
                <ShieldCheck className="mt-0.5 size-5 shrink-0 text-wine" aria-hidden />
                <p className="min-w-0 flex-1">
                  Before you meet: choose a public place, tell a friend, and arrange your own way home.{" "}
                  <Link href="/safety" className="font-medium text-ink underline underline-offset-4">
                    Safety advice
                  </Link>
                </p>
                <button
                  type="button"
                  onClick={dismissTip}
                  aria-label="Dismiss safety reminder"
                  className="-mr-2 -mt-1.5 grid size-11 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-sand hover:text-ink"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </aside>
            ) : null}

            {hasMore ? (
              <div className="flex h-12 items-center justify-center">
                <Button variant="ghost" size="sm" className="h-11" loading={loadingEarlier} onClick={() => void loadEarlier()}>
                  Load earlier messages
                </Button>
              </div>
            ) : null}

            {items.length === 0 ? (
              <div className="grid flex-1 place-items-center py-10 text-center">
                <div className="max-w-xs">
                  <Avatar path={other.photo_path} name={other.display_name} size="lg" className="mx-auto" />
                  <h2 className="mt-4 text-2xl">You matched with {name}</h2>
                  <p className="mt-1 text-ink-soft">Say hello. A question about something on their profile is a good start.</p>
                </div>
              </div>
            ) : (
              <ol aria-label="Messages" className="mt-auto">
                {rows.map(({ item, day, grouped }) => (
                  <React.Fragment key={item.key}>
                    {day ? (
                      <li className="mt-5 flex justify-center first:mt-1" role="separator">
                        <span className="rounded-full bg-sand px-3 py-1 text-xs text-ink-soft">{day}</span>
                      </li>
                    ) : null}
                    <MessageRow
                      item={item}
                      mine={item.sender_id === me}
                      grouped={grouped}
                      seen={seenKey === item.key}
                      otherName={name}
                      onMenu={openMenu}
                      onOpenImage={openImage}
                      onRetry={retry}
                      onDiscard={discard}
                    />
                  </React.Fragment>
                ))}
              </ol>
            )}
          </div>
        </div>

        {newCount > 0 ? (
          <button
            type="button"
            onClick={jumpToBottom}
            className="absolute bottom-3 left-1/2 inline-flex h-11 -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-paper shadow-float"
          >
            <ArrowDown className="size-4" aria-hidden />
            {newCount === 1 ? "New message" : "New messages"}
          </button>
        ) : null}
      </div>

      <div aria-live="polite" className="sr-only">{announce}</div>

      {detail.can_send ? (
        <Composer name={name} onSendText={sendText} onSendImage={sendImage} onSendVoice={sendVoice} onTyping={sendTyping} />
      ) : (
        <div className="border-t border-line/70 bg-paper px-5 pt-4 text-center text-sm text-ink-soft safe-bottom">
          <p className="mx-auto max-w-md pb-2">
            You cannot send messages in this conversation right now. This happens when one of the accounts is
            paused or under review.
          </p>
        </div>
      )}

      {/* Message options */}
      <Dialog open={Boolean(menuFor)} onOpenChange={(open) => !open && setMenuFor(null)}>
        {menuFor ? (
          <DialogContent title="Message options" hideTitle>
            <div className="space-y-1 pt-6">
              {menuFor.kind === "text" && menuFor.body ? (
                <button type="button" className={sheetButton} onClick={() => void copyText(menuFor.body ?? "")}>
                  <Copy className="size-4" aria-hidden /> Copy text
                </button>
              ) : null}
              {menuMine ? (
                <button
                  type="button"
                  className={`${sheetButton} text-danger`}
                  onClick={() => {
                    setDeleteFor(menuFor);
                    setMenuFor(null);
                  }}
                >
                  <Trash2 className="size-4" aria-hidden /> Delete message
                </button>
              ) : (
                <button
                  type="button"
                  className={`${sheetButton} text-danger`}
                  onClick={() => {
                    setReport({ userId: other.id, userName: other.display_name, type: "message", id: menuFor.id });
                    setMenuFor(null);
                  }}
                >
                  <Flag className="size-4" aria-hidden /> Report message
                </button>
              )}
            </div>
          </DialogContent>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteFor)}
        onOpenChange={(open) => !open && !deleting && setDeleteFor(null)}
        title="Delete this message?"
        description={`It is removed for both of you. ${name} will see that a message was deleted.`}
        confirmLabel="Delete message"
        destructive
        loading={deleting}
        onConfirm={deleteMessage}
      />

      <ReportDialog target={report} onOpenChange={(open) => !open && setReport(null)} onDone={(blocked) => blocked && leave()} />

      {/* Photo viewer */}
      <Dialog open={Boolean(viewer)} onOpenChange={(open) => !open && setViewer(null)}>
        {viewer ? (
          <DialogContent title="Photo" hideTitle variant="center" className="w-[min(44rem,calc(100vw-1rem))] bg-night text-paper">
            <Photo
              bucket="chat-media"
              path={viewer}
              alt="Photo from this conversation"
              eager
              className="mt-8 h-[72dvh] w-full rounded-control bg-night"
              imgClassName="object-contain"
            />
          </DialogContent>
        ) : null}
      </Dialog>

      {/* Private photo sharing */}
      <Dialog open={shareOpen} onOpenChange={(open) => !shareBusy && setShareOpen(open)}>
        <DialogContent
          title="Private photos"
          description={
            shared
              ? `${name} can see your private photos. You can stop sharing at any time.`
              : `Your private photos stay hidden until you choose to share them. Only ${name} will be able to see them, and you can stop at any time.`
          }
        >
          <div className="flex flex-col gap-2">
            <Button block variant={shared ? "dangerOutline" : "primary"} loading={shareBusy} onClick={() => void toggleShare()}>
              {shared ? "Stop sharing private photos" : `Share my private photos with ${name}`}
            </Button>
            <Button block variant="outline" disabled={shareBusy} onClick={() => setShareOpen(false)}>
              Not now
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </ChatFrame>
  );
}
