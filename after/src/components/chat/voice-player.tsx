"use client";

import * as React from "react";
import { Loader2, Pause, Play } from "lucide-react";
import { forgetSignedUrl, signedUrl } from "@/lib/media";
import { cn } from "@/lib/utils";

/** Only one voice note plays at a time across the conversation. */
let activeAudio: HTMLAudioElement | null = null;

function mmss(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

type PlayerState = "idle" | "loading" | "playing" | "paused" | "error";

interface VoicePlayerProps {
  path: string;
  durationMs: number | null;
  mine: boolean;
}

/**
 * Compact player for a private voice note. The signed URL is requested only when the person
 * presses play, lives in memory, and is requested again once if it has expired.
 */
export function VoicePlayer({ path, durationMs, mine }: VoicePlayerProps) {
  const audioRef = React.useRef<HTMLAudioElement>(null);
  const retriedRef = React.useRef(false);
  const [state, setState] = React.useState<PlayerState>("idle");
  const [position, setPosition] = React.useState(0);
  const [measured, setMeasured] = React.useState<number | null>(null);

  const total = durationMs && durationMs > 0 ? durationMs / 1000 : (measured ?? 0);
  const fraction = total > 0 ? Math.min(1, position / total) : 0;

  React.useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (!audio) return;
      audio.pause();
      if (activeAudio === audio) activeAudio = null;
    };
  }, []);

  async function start(fresh: boolean) {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      if (fresh || !audio.getAttribute("src")) {
        setState("loading");
        if (fresh) forgetSignedUrl("chat-media", path);
        const url = await signedUrl("chat-media", path);
        if (!url) {
          setState("error");
          return;
        }
        audio.src = url;
      }
      if (activeAudio && activeAudio !== audio) activeAudio.pause();
      activeAudio = audio;
      await audio.play();
    } catch {
      setState("error");
    }
  }

  function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (state === "playing") {
      audio.pause();
      return;
    }
    if (state === "loading") return;
    if (state === "error") retriedRef.current = false;
    void start(state === "error");
  }

  function seekTo(seconds: number) {
    const audio = audioRef.current;
    if (!audio || !audio.getAttribute("src") || total <= 0) return;
    const next = Math.min(Math.max(0, seconds), total);
    try {
      audio.currentTime = next;
      setPosition(next);
    } catch {
      // Some recordings cannot be seeked until fully buffered.
    }
  }

  const label = state === "playing" ? "Pause voice note" : "Play voice note";

  return (
    <div className="flex w-56 max-w-full items-center gap-2.5">
      <audio
        ref={audioRef}
        preload="none"
        className="hidden"
        onPlay={() => setState("playing")}
        onPause={() => setState((s) => (s === "playing" ? "paused" : s))}
        onEnded={() => {
          setState("idle");
          setPosition(0);
        }}
        onTimeUpdate={(e) => setPosition(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setMeasured(d);
        }}
        onError={() => {
          // The signed URL may have expired: ask for a new one once.
          if (!retriedRef.current) {
            retriedRef.current = true;
            void start(true);
          } else {
            setState("error");
          }
        }}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-full transition-colors",
          mine ? "bg-paper/15 text-paper hover:bg-paper/25" : "bg-blush/70 text-wine-deep hover:bg-blush",
        )}
      >
        {state === "loading" ? (
          <Loader2 className="size-5 animate-spin" aria-hidden />
        ) : state === "playing" ? (
          <Pause className="size-5" aria-hidden />
        ) : (
          <Play className="size-5 translate-x-px" aria-hidden />
        )}
      </button>
      <div className="min-w-0 flex-1">
        <div
          role="slider"
          tabIndex={0}
          aria-label="Voice note position"
          aria-valuemin={0}
          aria-valuemax={Math.round(total)}
          aria-valuenow={Math.round(position)}
          aria-valuetext={`${mmss(position)} of ${mmss(total)}`}
          className="group flex h-6 cursor-pointer items-center"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            if (rect.width > 0) seekTo(((e.clientX - rect.left) / rect.width) * total);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              e.preventDefault();
              seekTo(position + 5);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              seekTo(position - 5);
            }
          }}
        >
          <div className={cn("h-1 w-full overflow-hidden rounded-full", mine ? "bg-paper/25" : "bg-line")}>
            <div
              className={cn("h-full rounded-full", mine ? "bg-paper" : "bg-wine")}
              style={{ width: `${fraction * 100}%` }}
            />
          </div>
        </div>
        <p className={cn("text-xs tabular-nums", mine ? "text-paper/80" : "text-ink-soft")}>
          {state === "error" ? (
            <span role="alert">This voice note cannot be played here</span>
          ) : (
            <>
              <span className="sr-only">Voice note, </span>
              {state === "playing" || state === "paused" ? `${mmss(position)} / ${mmss(total)}` : mmss(total)}
            </>
          )}
        </p>
      </div>
    </div>
  );
}
