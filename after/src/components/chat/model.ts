import type { Message } from "@/lib/types";

export const PAGE_SIZE = 40;
export const MESSAGE_COLUMNS =
  "id, conversation_id, sender_id, kind, body, media_path, media_duration_ms, created_at, deleted_at";

/** A message in the open conversation. `local` marks one that has not reached the server yet. */
export interface ChatItem extends Message {
  /** Stable React key: survives the swap from the optimistic bubble to the stored row. */
  key: string;
  local?: { status: "sending" | "failed"; error?: string };
}

export function toItem(row: Message): ChatItem {
  return {
    id: row.id,
    conversation_id: row.conversation_id,
    sender_id: row.sender_id,
    kind: row.kind,
    body: row.body,
    media_path: row.media_path,
    media_duration_ms: row.media_duration_ms,
    created_at: row.created_at,
    deleted_at: row.deleted_at,
    key: row.id,
  };
}

function ordered(items: ChatItem[]): ChatItem[] {
  const stored = items
    .filter((m) => !m.local)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  return [...stored, ...items.filter((m) => m.local)];
}

export type MergeMode = "insert" | "update" | "sync" | "page";

/** Tolerance for the difference between this device's clock and the server's. */
const CLOCK_SLACK_MS = 120_000;

/**
 * Fold rows from the server into the list.
 * - A row whose id is already shown replaces it (edits such as deletion).
 * - A new row from me takes the place of the matching optimistic bubble, so nothing is shown twice
 *   whichever arrives first: the insert response or the Realtime event.
 * - "page" adds an older page as-is and never touches optimistic bubbles.
 * - "update" never adds rows (the message may belong to a page that is not loaded).
 * - "sync" replaces the stored rows entirely when the fetched page no longer overlaps them.
 */
export function mergeRows(items: ChatItem[], rows: Message[], mode: MergeMode, replaceKey?: string): ChatItem[] {
  let next = items.slice();
  if (mode === "sync") {
    const shown = new Set(next.filter((m) => !m.local).map((m) => m.id));
    if (shown.size > 0 && rows.length > 0 && !rows.some((r) => shown.has(r.id))) {
      next = next.filter((m) => m.local);
    }
  }
  for (const row of rows) {
    const existing = next.findIndex((m) => !m.local && m.id === row.id);
    if (existing >= 0) {
      next[existing] = { ...toItem(row), key: next[existing]!.key };
      if (replaceKey) next = next.filter((m) => m.key !== replaceKey || !m.local);
      continue;
    }
    if (mode === "update") continue;
    let slot = replaceKey ? next.findIndex((m) => m.key === replaceKey) : -1;
    if (slot < 0 && mode !== "page") {
      slot = next.findIndex(
        (m) =>
          m.local?.status === "sending" &&
          Date.parse(row.created_at) >= Date.parse(m.created_at) - CLOCK_SLACK_MS &&
          m.sender_id === row.sender_id &&
          m.kind === row.kind &&
          (row.kind === "text" ? m.body === row.body : m.media_path !== null && m.media_path === row.media_path),
      );
    }
    if (slot >= 0) next[slot] = { ...toItem(row), key: next[slot]!.key };
    else next.push(toItem(row));
  }
  return ordered(next);
}

export function isMessageRow(value: unknown): value is Message {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.id === "string" && typeof v.sender_id === "string" && typeof v.created_at === "string" && typeof v.kind === "string";
}
