"use client";

import * as React from "react";
import { ChoiceChip } from "@/components/ui/chip";
import type { Interest } from "@/lib/types";

function categoryLabel(category: string): string {
  const text = category.replace(/[_-]+/g, " ").trim();
  return text ? text[0]!.toUpperCase() + text.slice(1) : "Other";
}

interface InterestsPickerProps {
  interests: Interest[];
  selected: number[];
  onChange: (ids: number[]) => void;
  /** Hard cap on how many can be chosen. */
  max?: number;
  /** Used to keep element ids unique when two pickers share a page. */
  idPrefix?: string;
}

/** Chips grouped by category. Controlled: the caller decides when to save. */
export function InterestsPicker({ interests, selected, onChange, max = 10, idPrefix = "interests" }: InterestsPickerProps) {
  const groups = React.useMemo(() => {
    const map = new Map<string, Interest[]>();
    for (const interest of interests) {
      const list = map.get(interest.category) ?? [];
      list.push(interest);
      map.set(interest.category, list);
    }
    return Array.from(map.entries());
  }, [interests]);

  const full = selected.length >= max;

  function toggle(id: number) {
    if (selected.includes(id)) onChange(selected.filter((s) => s !== id));
    else if (!full) onChange([...selected, id]);
  }

  if (interests.length === 0) {
    return <p className="text-sm text-ink-soft">No interests are available to choose from yet.</p>;
  }

  return (
    <div className="space-y-5">
      {groups.map(([category, list]) => (
        <fieldset key={category}>
          <legend id={`${idPrefix}-${category}`} className="text-sm font-medium text-ink-soft">{categoryLabel(category)}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {list.map((interest) => {
              const isSelected = selected.includes(interest.id);
              return (
                <ChoiceChip
                  key={interest.id}
                  selected={isSelected}
                  disabled={!isSelected && full}
                  className="disabled:opacity-45"
                  onClick={() => toggle(interest.id)}
                >
                  {interest.name}
                </ChoiceChip>
              );
            })}
          </div>
        </fieldset>
      ))}
      <p aria-live="polite" className="text-sm text-ink-soft">
        {selected.length} of {max} chosen{full ? ". Remove one to pick another." : "."}
      </p>
    </div>
  );
}
