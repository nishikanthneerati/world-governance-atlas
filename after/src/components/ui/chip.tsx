import * as React from "react";
import { cn } from "@/lib/utils";

/** Static label. */
export function Chip({
  className, tone = "plain", ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: "plain" | "wine" | "shared" | "ok" | "warn" | "danger" }) {
  const tones = {
    plain: "border-line bg-paper text-ink-soft",
    wine: "border-wine/25 bg-blush/60 text-wine-deep",
    shared: "border-wine bg-wine text-paper",
    ok: "border-ok/30 bg-ok/10 text-ok",
    warn: "border-warn/30 bg-warn/10 text-warn",
    danger: "border-danger/30 bg-danger/10 text-danger",
  } as const;
  return (
    <span
      className={cn("inline-flex h-7 items-center gap-1 rounded-full border px-3 text-[0.8rem] leading-none", tones[tone], className)}
      {...props}
    />
  );
}

/** Toggleable chip for multi-select lists. */
export function ChoiceChip({
  selected, className, children, ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "inline-flex min-h-11 items-center rounded-full border px-4 text-sm transition-colors",
        selected ? "border-wine bg-wine text-paper" : "border-line bg-paper text-ink hover:border-ink-faint",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
