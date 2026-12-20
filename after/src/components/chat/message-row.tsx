"use client";

import * as React from "react";
import { AlertCircle, Loader2, MoreHorizontal } from "lucide-react";
import { Photo } from "@/components/app/photo";
import { VoicePlayer } from "@/components/chat/voice-player";
import type { ChatItem } from "@/components/chat/model";
import { clockTime, cn } from "@/lib/utils";

const LONG_PRESS_MS = 480;

interface MessageRowProps {
  item: ChatItem;
  mine: boolean;
  /** Follows a message from the same person, so it sits closer. */
  grouped: boolean;
  seen: boolean;
  otherName: string;
  onMenu: (item: ChatItem) => void;
  onOpenImage: (path: string) => void;
  onRetry: (key: string) => void;
  onDiscard: (key: string) => void;
}

function MessageRowImpl({ item, mine, grouped, seen, otherName, onMenu, onOpenImage, onRetry, onDiscard }: MessageRowProps) {
  const pressRef = React.useRef<{ timer: number; x: number; y: number } | null>(null);
  const touchRef = React.useRef(false);
  /** Set when a long-press opened the menu, so lifting the finger does not also tap the photo or player. */
  const suppressClickRef = React.useRef(false);
  const deleted = Boolean(item.deleted_at);
  const pending = item.local?.status === "sending";
  const failed = item.local?.status === "failed";
  const canAct = !item.local && !deleted;

  function clearPress() {
    if (pressRef.current) {
      window.clearTimeout(pressRef.current.timer);
      pressRef.current = null;
    }
  }
  React.useEffect(() => clearPress, []);

  const pressHandlers = canAct
    ? {
        onPointerDown: (e: React.PointerEvent) => {
          touchRef.current = e.pointerType !== "mouse";
          suppressClickRef.current = false;
          if (!touchRef.current) return;
          clearPress();
          pressRef.current = {
            x: e.clientX,
            y: e.clientY,
            timer: window.setTimeout(() => {
              pressRef.current = null;
              suppressClickRef.current = true;
              onMenu(item);
            }, LONG_PRESS_MS),
          };
        },
        onPointerMove: (e: React.PointerEvent) => {
          const p = pressRef.current;
          if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) clearPress();
        },
        onPointerUp: clearPress,
        onPointerCancel: clearPress,
        onPointerLeave: clearPress,
        onClickCapture: (e: React.MouseEvent) => {
          if (!suppressClickRef.current) return;
          suppressClickRef.current = false;
          e.preventDefault();
          e.stopPropagation();
        },
        onContextMenu: (e: React.MouseEvent) => {
          // Touch long-press: our sheet replaces the browser's callout. Mouse right-click is left alone.
          if (touchRef.current) e.preventDefault();
        },
      }
    : {};

  const who = mine ? "You" : otherName;
  const time = clockTime(item.created_at);

  let content: React.ReactNode;
  if (deleted) {
    content = <p className={cn("px-4 py-2.5 italic", mine ? "text-paper/75" : "text-ink-faint")}>Message deleted</p>;
  } else if (item.kind === "image") {
    content =
      item.media_path && !item.local ? (
        <button
          type="button"
          onClick={() => item.media_path && onOpenImage(item.media_path)}
          aria-label={`Open photo from ${who}, ${time}`}
          className="block w-60 max-w-full overflow-hidden rounded-[1.15rem]"
        >
          <Photo bucket="chat-media" path={item.media_path} alt={`Photo from ${who}`} className="aspect-[4/5] w-full" />
        </button>
      ) : (
        <div className="grid aspect-[4/5] w-60 max-w-full place-items-center rounded-[1.15rem] bg-wine-deep/40 text-sm text-paper/85">
          {failed ? "Photo not sent" : (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" aria-hidden /> Sending photo
            </span>
          )}
        </div>
      );
  } else if (item.kind === "voice") {
    content =
      item.media_path && !item.local ? (
        <div className="px-2.5 py-2">
          <VoicePlayer path={item.media_path} durationMs={item.media_duration_ms} mine={mine} />
        </div>
      ) : (
        <p className="inline-flex h-[3.75rem] w-56 max-w-full items-center gap-2 px-4 text-sm text-paper/85">
          {failed ? "Voice note not sent" : (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden /> Sending voice note
            </>
          )}
        </p>
      );
  } else {
    content = <p className="whitespace-pre-wrap px-4 py-2.5 leading-snug [overflow-wrap:anywhere]">{item.body}</p>;
  }

  const isMedia = !deleted && item.kind === "image";

  return (
    <li className={cn("group/msg flex flex-col", mine ? "items-end" : "items-start", grouped ? "mt-1" : "mt-3")}>
      <div className={cn("flex max-w-[86%] items-center gap-1 sm:max-w-[70%]", mine && "flex-row-reverse")}>
        <div
          {...pressHandlers}
          className={cn(
            "min-w-0 [@media(hover:none)]:select-none [@media(hover:none)]:[-webkit-touch-callout:none]",
            isMedia ? "rounded-[1.4rem] p-1" : "rounded-[1.4rem]",
            mine ? "rounded-br-md bg-wine text-paper" : "rounded-bl-md border border-line/70 bg-paper text-ink",
            pending && "opacity-70",
            failed && "opacity-80 ring-2 ring-danger/50",
          )}
        >
          <span className="sr-only">{who}: </span>
          {content}
        </div>
        {canAct ? (
          <button
            type="button"
            onClick={() => onMenu(item)}
            aria-label={`Options for message from ${who}, ${time}`}
            className="grid size-11 shrink-0 place-items-center rounded-full text-ink-faint transition-opacity hover:bg-sand hover:text-ink focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/msg:opacity-100"
          >
            <MoreHorizontal className="size-5" aria-hidden />
          </button>
        ) : null}
      </div>

      {failed ? (
        <div role="alert" className="mt-1 flex max-w-[86%] flex-col items-end gap-1 text-right text-sm">
          <p className="inline-flex items-start gap-1.5 text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>Not sent. {item.local?.error}</span>
          </p>
          <div className="flex gap-1">
            <button type="button" onClick={() => onRetry(item.key)} className="inline-flex h-11 items-center rounded-full px-4 font-medium text-wine hover:bg-sand">
              Retry
            </button>
            <button type="button" onClick={() => onDiscard(item.key)} className="inline-flex h-11 items-center rounded-full px-4 text-ink-soft hover:bg-sand">
              Discard
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-0.5 px-1.5 text-[0.7rem] text-ink-faint">
          {pending ? "Sending" : <time dateTime={item.created_at}>{time}</time>}
          {seen ? <span> · Seen</span> : null}
        </p>
      )}
    </li>
  );
}

export const MessageRow = React.memo(MessageRowImpl);
