"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

const KEY = "after-accent";
const OPTIONS = [
  { value: "orange", label: "Orange", swatch: "#ff6a1f" },
  { value: "yellow", label: "Yellow", swatch: "#ffe500" },
  { value: "lime", label: "Lime", swatch: "#c6ff3d" },
  { value: "pink", label: "Pink", swatch: "#ff3d9a" },
  { value: "cyan", label: "Cyan", swatch: "#2de2ff" },
] as const;
type Accent = (typeof OPTIONS)[number]["value"];

function read(): Accent {
  try {
    const stored = localStorage.getItem(KEY);
    return OPTIONS.some((o) => o.value === stored) ? (stored as Accent) : "orange";
  } catch {
    return "orange";
  }
}

const subscribe = (notify: () => void) => {
  window.addEventListener("storage", notify);
  window.addEventListener("after-accent", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("after-accent", notify);
  };
};

/** The neon the app is lit with. Stored on this device only. */
export function AccentPicker() {
  const accent = React.useSyncExternalStore<Accent>(subscribe, read, () => "orange");

  function choose(next: Accent) {
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Private browsing: the choice still applies until the page is closed.
    }
    const root = window.document.documentElement;
    if (next === "orange") root.removeAttribute("data-accent");
    else root.setAttribute("data-accent", next);
    window.dispatchEvent(new Event("after-accent"));
  }

  return (
    <div role="radiogroup" aria-label="Neon colour" className="flex flex-wrap gap-3">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={accent === option.value}
          onClick={() => choose(option.value)}
          className={cn(
            "flex h-11 items-center gap-2 rounded-full border px-4 text-sm transition-colors",
            accent === option.value ? "border-ink text-ink" : "border-line text-ink-soft hover:text-ink",
          )}
        >
          <span aria-hidden className="size-4 rounded-full" style={{ backgroundColor: option.swatch }} />
          {option.label}
        </button>
      ))}
    </div>
  );
}
