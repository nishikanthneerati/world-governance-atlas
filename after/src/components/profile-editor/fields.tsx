"use client";

import * as React from "react";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChoiceChip } from "@/components/ui/chip";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { GENDERS, INTENTIONS, type Gender, type Intention } from "@/lib/constants";
import type { Interest } from "@/lib/types";
import { InterestsPicker } from "./interests-picker";
import type { PrefsDraft } from "./data";

// ---- Basics -----------------------------------------------------------------------------------

export interface Coordinates {
  lat: number;
  lng: number;
}

/** One reading, rounded to 0.1 degrees (about 11 km) before it is kept anywhere. */
function readApproximateLocation(): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      reject(new Error("This browser cannot share a location. You can carry on without it."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: Math.round(position.coords.latitude * 10) / 10,
          lng: Math.round(position.coords.longitude * 10) / 10,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error("Location access was declined. You can carry on without it, or allow it in your browser settings and try again."));
        } else if (err.code === err.TIMEOUT) {
          reject(new Error("Finding your location took too long. Try again, or carry on without it."));
        } else {
          reject(new Error("Your location is not available right now. You can carry on without it."));
        }
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 10 * 60_000 },
    );
  });
}

interface LocationFieldProps {
  /** Whether approximate coordinates are currently set (the values themselves are never shown). */
  hasLocation: boolean;
  onChange: (coords: Coordinates | null) => void;
  /** The label of the button that saves the surrounding form, e.g. "Continue". */
  saveLabel?: string;
}

export function LocationField({ hasLocation, onChange, saveLabel = "Save" }: LocationFieldProps) {
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function locate() {
    setBusy(true);
    setMessage(null);
    try {
      onChange(await readApproximateLocation());
      setMessage({ tone: "ok", text: `Approximate location added. Choose ${saveLabel} to keep it.` });
    } catch (err) {
      setMessage({ tone: "error", text: err instanceof Error ? err.message : "Your location is not available right now." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-control border border-line bg-paper px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">
            Approximate location <span className="ml-1.5 font-normal text-ink-faint">optional</span>
          </p>
          <p className="mt-0.5 text-sm text-ink-soft">
            {hasLocation ? "Set. " : ""}Used only to work out rough distance. It is rounded to about 11 km and never shown to anyone.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="h-11" loading={busy} onClick={() => void locate()}>
            {busy ? null : <MapPin className="size-4" aria-hidden />}
            {hasLocation ? "Update my approximate location" : "Use my approximate location"}
          </Button>
          {hasLocation ? (
            <Button
              variant="quiet"
              size="sm"
              className="h-11"
              disabled={busy}
              onClick={() => {
                onChange(null);
                setMessage({ tone: "ok", text: `Location removed. Choose ${saveLabel} to confirm.` });
              }}
            >
              Remove
            </Button>
          ) : null}
        </div>
      </div>
      <div aria-live="polite">
        {message ? (
          <p role={message.tone === "error" ? "alert" : undefined} className={message.tone === "error" ? "mt-2 text-sm text-danger" : "mt-2 text-sm text-ok"}>
            {message.text}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function GenderField({ id, value, onChange }: { id: string; value: Gender | ""; onChange: (value: Gender | "") => void }) {
  return (
    <Field label="Gender" htmlFor={id}>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value as Gender | "")} required>
        <option value="" disabled>Choose one</option>
        {GENDERS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
      </Select>
    </Field>
  );
}

// ---- About ------------------------------------------------------------------------------------

export interface AboutDraft {
  bio: string;
  profession: string;
  education: string;
}

export const BIO_MAX = 600;

export function AboutFields({ idPrefix, value, onChange }: { idPrefix: string; value: AboutDraft; onChange: (value: AboutDraft) => void }) {
  return (
    <div className="space-y-4">
      <Field
        label="About you"
        htmlFor={`${idPrefix}-bio`}
        optional
        counter={`${value.bio.length}/${BIO_MAX}`}
        hint="A few honest lines. Do not include contact details."
      >
        <Textarea
          id={`${idPrefix}-bio`}
          value={value.bio}
          maxLength={BIO_MAX}
          rows={5}
          onChange={(e) => onChange({ ...value, bio: e.target.value })}
        />
      </Field>
      <Field label="Profession" htmlFor={`${idPrefix}-profession`} optional>
        <Input
          id={`${idPrefix}-profession`}
          value={value.profession}
          maxLength={80}
          autoComplete="organization-title"
          onChange={(e) => onChange({ ...value, profession: e.target.value })}
        />
      </Field>
      <Field label="Education" htmlFor={`${idPrefix}-education`} optional>
        <Input
          id={`${idPrefix}-education`}
          value={value.education}
          maxLength={80}
          onChange={(e) => onChange({ ...value, education: e.target.value })}
        />
      </Field>
    </div>
  );
}

// ---- Multi-select chip groups -------------------------------------------------------------------

function toggleIn<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function IntentionsField({
  legend, hint, value, onChange,
}: { legend: string; hint?: string; value: Intention[]; onChange: (value: Intention[]) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">{legend}</legend>
      {hint ? <p className="mt-1 text-sm text-ink-soft">{hint}</p> : null}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {INTENTIONS.map((i) => (
          <ChoiceChip key={i.value} selected={value.includes(i.value)} onClick={() => onChange(toggleIn(value, i.value))}>
            {i.label}
          </ChoiceChip>
        ))}
      </div>
    </fieldset>
  );
}

export function GendersField({
  legend, hint, value, onChange,
}: { legend: string; hint?: string; value: Gender[]; onChange: (value: Gender[]) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">{legend}</legend>
      {hint ? <p className="mt-1 text-sm text-ink-soft">{hint}</p> : null}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {GENDERS.map((g) => (
          <ChoiceChip key={g.value} selected={value.includes(g.value)} onClick={() => onChange(toggleIn(value, g.value))}>
            {g.plural}
          </ChoiceChip>
        ))}
      </div>
    </fieldset>
  );
}

// ---- Discovery preferences ----------------------------------------------------------------------

const DISTANCES = [10, 25, 50, 100, 250];

interface PreferencesFieldsProps {
  idPrefix: string;
  value: PrefsDraft;
  onChange: (value: PrefsDraft) => void;
  /** Whether the person has an approximate location saved; distance needs one. */
  hasLocation: boolean;
  /** Pass the interest catalog to also show the city and interest filters. */
  extended?: { interests: Interest[] };
}

export function PreferencesFields({ idPrefix, value, onChange, hasLocation, extended }: PreferencesFieldsProps) {
  const distances =
    value.max_distance_km !== null && !DISTANCES.includes(value.max_distance_km)
      ? [...DISTANCES, value.max_distance_km].sort((a, b) => a - b)
      : DISTANCES;
  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="text-sm font-medium">Age range</legend>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <Field label="Youngest" htmlFor={`${idPrefix}-min-age`}>
            <Input
              id={`${idPrefix}-min-age`}
              type="number"
              inputMode="numeric"
              min={18}
              max={120}
              value={value.min_age}
              onChange={(e) => onChange({ ...value, min_age: e.target.value })}
            />
          </Field>
          <Field label="Oldest" htmlFor={`${idPrefix}-max-age`}>
            <Input
              id={`${idPrefix}-max-age`}
              type="number"
              inputMode="numeric"
              min={18}
              max={120}
              value={value.max_age}
              onChange={(e) => onChange({ ...value, max_age: e.target.value })}
            />
          </Field>
        </div>
        <p className="mt-1.5 text-sm text-ink-soft">Everyone on AFTER is 18 or over.</p>
      </fieldset>

      <GendersField
        legend="Show me"
        hint={value.genders.length === 0 ? "Nothing selected means everyone." : undefined}
        value={value.genders}
        onChange={(genders) => onChange({ ...value, genders })}
      />

      <Field
        label="Maximum distance"
        htmlFor={`${idPrefix}-distance`}
        hint={hasLocation ? "Measured roughly, from your approximate location." : "Distance only applies once you add an approximate location to your profile."}
      >
        <Select
          id={`${idPrefix}-distance`}
          value={value.max_distance_km === null ? "" : String(value.max_distance_km)}
          onChange={(e) => onChange({ ...value, max_distance_km: e.target.value ? Number(e.target.value) : null })}
        >
          <option value="">Anywhere</option>
          {distances.map((km) => <option key={km} value={km}>Within {km} km</option>)}
        </Select>
      </Field>

      <IntentionsField
        legend="Looking for people open to"
        hint={value.intentions.length === 0 ? "Nothing selected means any intention." : undefined}
        value={value.intentions}
        onChange={(intentions) => onChange({ ...value, intentions })}
      />

      {extended ? (
        <>
          <Field label="City" htmlFor={`${idPrefix}-city`} optional hint="Only show people who list this city. Leave empty for any city.">
            <Input
              id={`${idPrefix}-city`}
              value={value.city}
              maxLength={80}
              onChange={(e) => onChange({ ...value, city: e.target.value })}
            />
          </Field>
          <div>
            <p className="text-sm font-medium">Shared interests <span className="ml-1.5 font-normal text-ink-faint">optional</span></p>
            <p className="mb-3 mt-1 text-sm text-ink-soft">Only show people who have at least one of these. Leave empty for no filter.</p>
            <InterestsPicker
              idPrefix={`${idPrefix}-interests`}
              interests={extended.interests}
              selected={value.interest_ids}
              max={10}
              onChange={(interest_ids) => onChange({ ...value, interest_ids })}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}
