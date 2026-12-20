"use client";

import * as React from "react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ChoiceChip } from "@/components/ui/chip";
import { Field, FormError, Input, Select } from "@/components/ui/field";
import { GENDERS, INTENTIONS, type Gender, type Intention } from "@/lib/constants";
import { errorMessage } from "@/lib/utils";
import type { Interest, UserPreferences } from "@/lib/types";
import { DEFAULT_FILTERS, DISTANCE_OPTIONS, MAX_AGE, MIN_AGE, type FilterValues } from "@/components/discover/filters";

interface FiltersDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preferences: UserPreferences;
  interests: Interest[];
  /** Called with the saved row after Apply or Reset. */
  onSaved: (preferences: UserPreferences) => void;
}

export function FiltersDialog({ open, ...rest }: FiltersDialogProps) {
  // Mounted only while open, so the form always starts from the saved preferences.
  if (!open) return null;
  return <FiltersForm {...rest} />;
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function FiltersForm({ onOpenChange, preferences, interests, onSaved }: Omit<FiltersDialogProps, "open">) {
  const [minAge, setMinAge] = React.useState(String(preferences.min_age));
  const [maxAge, setMaxAge] = React.useState(String(Math.min(preferences.max_age, MAX_AGE)));
  const [genders, setGenders] = React.useState<Gender[]>(preferences.genders);
  const [distance, setDistance] = React.useState<number | null>(preferences.max_distance_km);
  const [intentions, setIntentions] = React.useState<Intention[]>(preferences.intentions);
  const [city, setCity] = React.useState(preferences.city ?? "");
  const [interestIds, setInterestIds] = React.useState<number[]>(preferences.interest_ids);
  const [busy, setBusy] = React.useState<"apply" | "reset" | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const groups = React.useMemo(() => {
    const byCategory = new Map<string, Interest[]>();
    for (const interest of interests) {
      const list = byCategory.get(interest.category);
      if (list) list.push(interest);
      else byCategory.set(interest.category, [interest]);
    }
    return [...byCategory.entries()];
  }, [interests]);

  // A saved distance that is not one of the presets stays selectable.
  const distanceOptions: number[] =
    distance !== null && !DISTANCE_OPTIONS.some((d) => d === distance)
      ? [...DISTANCE_OPTIONS, distance].sort((a, b) => a - b)
      : [...DISTANCE_OPTIONS];

  async function save(values: FilterValues, kind: "apply" | "reset") {
    setBusy(kind);
    setError(null);
    try {
      const { data, error: saveError } = await supabaseBrowser()
        .from("user_preferences")
        .update(values)
        .eq("user_id", preferences.user_id)
        .select("user_id, min_age, max_age, genders, max_distance_km, intentions, city, interest_ids")
        .single();
      if (saveError) throw saveError;
      onSaved(data as UserPreferences);
      toast.success(kind === "reset" ? "Filters cleared" : "Filters applied");
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(null);
    }
  }

  function apply() {
    const min = Number(minAge);
    const max = Number(maxAge);
    if (!Number.isInteger(min) || !Number.isInteger(max)) {
      setError("Enter ages as whole numbers.");
      return;
    }
    if (min < MIN_AGE) {
      setError(`The youngest age you can choose is ${MIN_AGE}.`);
      return;
    }
    if (max > MAX_AGE) {
      setError(`The oldest age you can choose is ${MAX_AGE}.`);
      return;
    }
    if (min > max) {
      setError("The youngest age cannot be higher than the oldest.");
      return;
    }
    void save(
      {
        min_age: min,
        max_age: max,
        genders,
        max_distance_km: distance,
        intentions,
        city: city.trim() ? city.trim() : null,
        interest_ids: interestIds,
      },
      "apply",
    );
  }

  const legend = "mb-2.5 text-sm font-medium text-ink";

  return (
    <Dialog open onOpenChange={(next) => (busy ? undefined : onOpenChange(next))}>
      <DialogContent title="Filters" description="Choose who you would like to see in Discover.">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
          className="space-y-7"
        >
          <fieldset>
            <legend className={legend}>Age</legend>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Youngest" htmlFor="filter-min-age">
                <Input
                  id="filter-min-age"
                  type="number"
                  inputMode="numeric"
                  min={MIN_AGE}
                  max={MAX_AGE}
                  value={minAge}
                  onChange={(e) => setMinAge(e.target.value)}
                />
              </Field>
              <Field label="Oldest" htmlFor="filter-max-age">
                <Input
                  id="filter-max-age"
                  type="number"
                  inputMode="numeric"
                  min={MIN_AGE}
                  max={MAX_AGE}
                  value={maxAge}
                  onChange={(e) => setMaxAge(e.target.value)}
                />
              </Field>
            </div>
          </fieldset>

          <fieldset>
            <legend className={legend}>
              Show me <span className="font-normal text-ink-faint">none selected means everyone</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {GENDERS.map((g) => (
                <ChoiceChip key={g.value} selected={genders.includes(g.value)} onClick={() => setGenders((v) => toggle(v, g.value))}>
                  {g.plural}
                </ChoiceChip>
              ))}
            </div>
          </fieldset>

          <Field
            label="Distance"
            htmlFor="filter-distance"
            hint="Based on the area on your profile. Exact locations are never shown."
          >
            <Select
              id="filter-distance"
              value={distance === null ? "" : String(distance)}
              onChange={(e) => setDistance(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">Anywhere</option>
              {distanceOptions.map((km) => (
                <option key={km} value={km}>
                  Within {km} km
                </option>
              ))}
            </Select>
          </Field>

          <Field label="City" htmlFor="filter-city" optional hint="Only show people in this city.">
            <Input
              id="filter-city"
              value={city}
              maxLength={80}
              autoComplete="off"
              onChange={(e) => setCity(e.target.value)}
              placeholder="Any city"
            />
          </Field>

          <fieldset>
            <legend className={legend}>
              Looking for <span className="font-normal text-ink-faint">any of these</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {INTENTIONS.map((i) => (
                <ChoiceChip
                  key={i.value}
                  selected={intentions.includes(i.value)}
                  onClick={() => setIntentions((v) => toggle(v, i.value))}
                >
                  {i.label}
                </ChoiceChip>
              ))}
            </div>
          </fieldset>

          {groups.length > 0 ? (
            <fieldset>
              <legend className={legend}>
                Interests <span className="font-normal text-ink-faint">shares at least one</span>
              </legend>
              <div className="space-y-4">
                {groups.map(([category, list]) => (
                  <div key={category}>
                    <p className="mb-2 text-[0.7rem] uppercase tracking-[0.14em] text-ink-faint">{category}</p>
                    <div className="flex flex-wrap gap-2">
                      {list.map((interest) => (
                        <ChoiceChip
                          key={interest.id}
                          selected={interestIds.includes(interest.id)}
                          onClick={() => setInterestIds((v) => toggle(v, interest.id))}
                        >
                          {interest.name}
                        </ChoiceChip>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </fieldset>
          ) : null}

          <div className="space-y-3">
            <FormError message={error} />
            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              <Button type="submit" block loading={busy === "apply"} disabled={busy !== null}>
                Apply
              </Button>
              <Button
                variant="outline"
                block
                loading={busy === "reset"}
                disabled={busy !== null}
                onClick={() => void save(DEFAULT_FILTERS, "reset")}
              >
                Reset
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
