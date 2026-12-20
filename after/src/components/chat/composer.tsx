"use client";

import * as React from "react";
import { ImagePlus, Mic, SendHorizontal, Trash2 } from "lucide-react";
import { CHAT_IMAGE_MAX_BYTES, PHOTO_TYPES, VOICE_MAX_MS } from "@/lib/constants";
import { validateImage } from "@/lib/media";
import { cn } from "@/lib/utils";

const MAX_CHARS = 2000;
const MAX_TEXTAREA_PX = 144;
const TYPING_INTERVAL_MS = 2000;
const VOICE_MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/ogg"];

export interface VoiceClip {
  blob: Blob;
  ext: string;
  durationMs: number;
}

interface ComposerProps {
  name: string;
  onSendText: (body: string) => void;
  onSendImage: (file: File) => void;
  onSendVoice: (clip: VoiceClip) => void;
  /** Called at most once every two seconds while the person is typing. */
  onTyping: () => void;
}

function voiceMimeType(): string | null {
  if (typeof window === "undefined") return null;
  if (typeof navigator.mediaDevices?.getUserMedia !== "function" || typeof window.MediaRecorder === "undefined") return null;
  return VOICE_MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) ?? null;
}

const noopSubscribe = () => () => undefined;

function extensionFor(mime: string): string {
  if (mime.startsWith("audio/mp4")) return "m4a";
  if (mime.startsWith("audio/ogg")) return "ogg";
  return "webm";
}

function microphoneProblem(err: unknown): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Microphone access is off. Allow it in your browser settings to send voice notes.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone was found on this device.";
  if (name === "NotReadableError") return "Your microphone is in use by another app.";
  return "Recording could not start. Try again.";
}

function timer(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

interface Recording {
  recorder: MediaRecorder;
  stream: MediaStream;
  chunks: Blob[];
  startedAt: number;
  tick: number;
  /** What to do with the audio once the recorder has flushed its last chunk. */
  intent: "send" | "cancel" | "hold";
}

export function Composer({ name, onSendText, onSendImage, onSendVoice, onTyping }: ComposerProps) {
  const [text, setText] = React.useState("");
  const [notice, setNotice] = React.useState<string | null>(null);
  const [voice, setVoice] = React.useState<"idle" | "requesting" | "recording" | "ready">("idle");
  const [elapsed, setElapsed] = React.useState(0);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const lastTypingRef = React.useRef(0);
  const recordingRef = React.useRef<Recording | null>(null);
  const heldRef = React.useRef<VoiceClip | null>(null);
  const mountedRef = React.useRef(true);

  // Capability check runs only in the browser; the server render never shows the button.
  const voiceMime = React.useSyncExternalStore(noopSubscribe, voiceMimeType, () => null);

  // Grow with the text up to a cap, then scroll inside.
  React.useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_TEXTAREA_PX)}px`;
    el.style.overflowY = el.scrollHeight > MAX_TEXTAREA_PX ? "auto" : "hidden";
  }, [text, voice]);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const rec = recordingRef.current;
      if (rec) {
        rec.intent = "cancel";
        window.clearInterval(rec.tick);
        if (rec.recorder.state !== "inactive") rec.recorder.stop();
        rec.stream.getTracks().forEach((t) => t.stop());
        recordingRef.current = null;
      }
    };
  }, []);

  function submitText() {
    const body = text.trim();
    if (!body) return;
    onSendText(body.slice(0, MAX_CHARS));
    setText("");
    setNotice(null);
    textareaRef.current?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    // On touch keyboards Enter makes a new line; the send button sends.
    if (window.matchMedia("(pointer: coarse)").matches) return;
    e.preventDefault();
    submitText();
  }

  function onChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setText(e.target.value);
    if (!e.target.value) return;
    const now = Date.now();
    if (now - lastTypingRef.current >= TYPING_INTERVAL_MS) {
      lastTypingRef.current = now;
      onTyping();
    }
  }

  function onPickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const problem = validateImage(file, CHAT_IMAGE_MAX_BYTES);
    if (problem) {
      setNotice(problem);
      return;
    }
    setNotice(null);
    onSendImage(file);
  }

  async function startRecording() {
    if (!voiceMime || voice !== "idle") return;
    setNotice(null);
    setVoice("requesting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      if (mountedRef.current) {
        setNotice(microphoneProblem(err));
        setVoice("idle");
      }
      return;
    }
    if (!mountedRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType: voiceMime });
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      setNotice("Recording could not start. Try again.");
      setVoice("idle");
      return;
    }
    const startedAt = performance.now();
    const rec: Recording = {
      recorder, stream, chunks: [], startedAt, intent: "hold",
      tick: window.setInterval(() => {
        const ms = performance.now() - startedAt;
        setElapsed(Math.min(ms, VOICE_MAX_MS));
        if (ms >= VOICE_MAX_MS) finishRecording("hold");
      }, 200),
    };
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) rec.chunks.push(ev.data);
    };
    recorder.onstop = () => {
      window.clearInterval(rec.tick);
      stream.getTracks().forEach((t) => t.stop());
      if (recordingRef.current === rec) recordingRef.current = null;
      if (!mountedRef.current || rec.intent === "cancel") return;
      const durationMs = Math.min(Math.round(performance.now() - startedAt), VOICE_MAX_MS);
      const mime = recorder.mimeType || voiceMime;
      const blob = new Blob(rec.chunks, { type: mime });
      if (blob.size === 0 || durationMs < 700) {
        setNotice("That recording was too short.");
        setVoice("idle");
        return;
      }
      const clip: VoiceClip = { blob, ext: extensionFor(mime), durationMs };
      if (rec.intent === "send") {
        onSendVoice(clip);
        setVoice("idle");
      } else {
        heldRef.current = clip;
        setElapsed(durationMs);
        setVoice("ready");
      }
    };
    recorder.onerror = () => {
      rec.intent = "cancel";
      if (recorder.state !== "inactive") recorder.stop();
      if (mountedRef.current) {
        setNotice("Recording stopped unexpectedly. Try again.");
        setVoice("idle");
      }
    };
    recordingRef.current = rec;
    setElapsed(0);
    setVoice("recording");
    recorder.start(1000);
  }

  function finishRecording(intent: Recording["intent"]) {
    const rec = recordingRef.current;
    if (!rec) return;
    rec.intent = intent;
    window.clearInterval(rec.tick);
    if (rec.recorder.state !== "inactive") rec.recorder.stop();
    if (intent === "cancel") setVoice("idle");
  }

  function sendVoice() {
    if (voice === "recording") {
      finishRecording("send");
    } else if (voice === "ready" && heldRef.current) {
      onSendVoice(heldRef.current);
      heldRef.current = null;
      setVoice("idle");
    }
  }

  function cancelVoice() {
    if (voice === "recording") finishRecording("cancel");
    heldRef.current = null;
    setVoice("idle");
  }

  const recordingUi = voice === "recording" || voice === "ready";
  const iconButton =
    "grid size-11 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-sand hover:text-ink disabled:opacity-50";

  return (
    <div className="border-t border-line/70 bg-paper px-2 pt-2 safe-bottom sm:px-4">
      <div className="mx-auto w-full max-w-3xl">
        {notice ? (
          <p role="alert" className="mb-2 flex items-start justify-between gap-3 rounded-control bg-sand px-4 py-2.5 text-sm text-ink">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="shrink-0 font-medium underline underline-offset-4">
              Dismiss
            </button>
          </p>
        ) : null}

        {recordingUi ? (
          <div className="flex min-h-12 items-center gap-2">
            <button type="button" onClick={cancelVoice} aria-label="Discard voice note" className={iconButton}>
              <Trash2 className="size-5" aria-hidden />
            </button>
            <div className="flex min-w-0 flex-1 items-center gap-3 rounded-full bg-sand px-4 py-2.5" role="status">
              <span
                aria-hidden
                className={cn("size-2.5 shrink-0 rounded-full", voice === "recording" ? "animate-pulse bg-danger" : "bg-ink-faint")}
              />
              <span className="tabular-nums">{timer(elapsed)}</span>
              <span className="truncate text-sm text-ink-soft">
                {voice === "recording" ? `Recording, up to ${timer(VOICE_MAX_MS)}` : "Ready to send"}
              </span>
            </div>
            <button
              type="button"
              onClick={sendVoice}
              aria-label="Send voice note"
              className="grid size-11 shrink-0 place-items-center rounded-full bg-wine text-paper transition-colors hover:bg-wine-deep"
            >
              <SendHorizontal className="size-5" aria-hidden />
            </button>
          </div>
        ) : (
          <form
            className="flex items-end gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              submitText();
            }}
          >
            <input
              ref={fileRef}
              type="file"
              accept={PHOTO_TYPES.join(",")}
              className="hidden"
              tabIndex={-1}
              aria-hidden
              onChange={onPickImage}
            />
            <button type="button" onClick={() => fileRef.current?.click()} aria-label="Send a photo" className={iconButton}>
              <ImagePlus className="size-5" aria-hidden />
            </button>
            {voiceMime ? (
              <button
                type="button"
                onClick={() => void startRecording()}
                disabled={voice === "requesting"}
                aria-label="Record a voice note"
                className={iconButton}
              >
                <Mic className="size-5" aria-hidden />
              </button>
            ) : null}
            <label htmlFor="chat-message" className="sr-only">Message {name}</label>
            <textarea
              id="chat-message"
              ref={textareaRef}
              rows={1}
              value={text}
              maxLength={MAX_CHARS}
              onChange={onChange}
              onKeyDown={onKeyDown}
              placeholder={`Message ${name}`}
              enterKeyHint="enter"
              autoComplete="off"
              className="min-h-11 min-w-0 flex-1 resize-none rounded-3xl border border-line bg-ivory px-4 py-2.5 text-base leading-snug text-ink placeholder:text-ink-faint focus:border-wine focus:outline-none focus:ring-2 focus:ring-wine/20"
            />
            <button
              type="submit"
              disabled={!text.trim()}
              aria-label="Send message"
              className="grid size-11 shrink-0 place-items-center rounded-full bg-wine text-paper transition-colors hover:bg-wine-deep disabled:bg-line disabled:text-ink-faint"
            >
              <SendHorizontal className="size-5" aria-hidden />
            </button>
          </form>
        )}
        {!recordingUi && text.length > MAX_CHARS - 200 ? (
          <p className="px-2 pt-1 text-right text-xs tabular-nums text-ink-faint">{text.length}/{MAX_CHARS}</p>
        ) : null}
      </div>
    </div>
  );
}
