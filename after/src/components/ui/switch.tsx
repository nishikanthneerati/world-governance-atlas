"use client";

import * as React from "react";
import { Switch as RadixSwitch } from "radix-ui";
import { cn } from "@/lib/utils";

interface SwitchRowProps {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (value: boolean) => void;
}

/** A full-width setting row: label and hint on the left, switch on the right. */
export function SwitchRow({ id, label, hint, checked, disabled, onCheckedChange }: SwitchRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block font-medium text-ink">{label}</span>
        {hint ? <span className="mt-0.5 block text-sm text-ink-soft">{hint}</span> : null}
      </label>
      <RadixSwitch.Root
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
        className={cn(
          "relative mt-0.5 h-7 w-12 shrink-0 rounded-full border border-transparent bg-line transition-colors",
          "data-[state=checked]:bg-wine disabled:opacity-50",
        )}
      >
        <RadixSwitch.Thumb className="block size-5 translate-x-1 rounded-full bg-paper shadow transition-transform data-[state=checked]:translate-x-6" />
      </RadixSwitch.Root>
    </div>
  );
}
