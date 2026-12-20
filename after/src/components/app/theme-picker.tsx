"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type Choice = "system" | "light" | "dark";
const KEY = "after-theme";
const OPTIONS: Array<{ value: Choice; label: string }> = [
  { value: "system", label: "Match device" },
  { value: "light", label: "White" },
  { value: "dark", label: "Black" },
];

function apply(choice: Choice) {
  const dark = choice === "dark" || (choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

function read(): Choice {
  try {
    const stored = localStorage.getItem(KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

const subscribe = (notify: () => void) => {
  window.addEventListener("storage", notify);
  window.addEventListener("after-theme", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("after-theme", notify);
  };
};

/** White, black, or whatever the device uses. Stored on this device only. */
export function ThemePicker() {
  const choice = React.useSyncExternalStore<Choice>(subscribe, read, () => "system");

  // While following the device, switch as soon as the device does.
  React.useEffect(() => {
    if (choice !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [choice]);

  function choose(next: Choice) {
    try {
      if (next === "system") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, next);
    } catch {
      // Private browsing: the choice still applies until the page is closed.
    }
    apply(next);
    window.dispatchEvent(new Event("after-theme"));
  }

  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-1 rounded-full border border-line bg-sand p-1">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={choice === option.value}
          onClick={() => choose(option.value)}
          className={cn(
            "h-11 rounded-full text-sm font-medium transition-colors",
            choice === option.value ? "bg-ink text-paper" : "text-ink-soft hover:text-ink",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
