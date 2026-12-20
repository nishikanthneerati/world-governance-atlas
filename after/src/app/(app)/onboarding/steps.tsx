"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { useMe } from "@/components/app/auth-provider";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { Button } from "@/components/ui/button";
import { ErrorState, PageSpinner } from "@/components/ui/feedback";
import { Field, FormError, Input } from "@/components/ui/field";
import {
  birthDateProblem, ensureOk, latestAdultBirthDate, loadInterestCatalog, loadMyInterestIds, loadPreferences,
  saveMyInterests, savePreferences, updateProfile, validatePrefs, type PrefsDraft,
} from "@/components/profile-editor/data";
import {
  AboutFields, GenderField, IntentionsField, LocationField, PreferencesFields, type AboutDraft, type Coordinates,
} from "@/components/profile-editor/fields";
import { InterestsPicker } from "@/components/profile-editor/interests-picker";
import { PhotoManager } from "@/components/profile-editor/photo-manager";
import { BlockedContacts, PrivacySwitches, VisibilityCards, useSettingsEditor } from "@/components/profile-editor/privacy-controls";
import { track } from "@/lib/analytics";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Gender, Intention } from "@/lib/constants";
import { errorMessage } from "@/lib/utils";
import type { Interest } from "@/lib/types";

export const TOTAL_STEPS = 5;

export interface StepProps {
  onBack?: () => void;
  onDone: () => void;
  goTo: (step: number) => void;
}

function StepForm({
  lede, error, busy, onBack, onSubmit, submitLabel = "Continue", children, extraError,
}: {
  lede: string;
  error: string | null;
  busy: boolean;
  onBack?: () => void;
  onSubmit: () => void | Promise<void>;
  submitLabel?: string;
  children: React.ReactNode;
  extraError?: React.ReactNode;
}) {
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void onSubmit();
      }}
    >
      <p className="text-ink-soft">{lede}</p>
      <div className="mt-7 space-y-6">{children}</div>
      <div className="mt-8 space-y-3">
        <FormError message={error} />
        {extraError}
        <div className="flex gap-3">
          {onBack ? (
            <Button variant="outline" onClick={onBack} disabled={busy}>Back</Button>
          ) : null}
          <Button type="submit" loading={busy} className="flex-1">{submitLabel}</Button>
        </div>
      </div>
    </form>
  );
}

/** Never move the saved step backwards when someone revisits an earlier step. */
function nextStep(current: number, completed: number): number {
  return Math.max(current, completed + 1);
}

// ---- Step 1: basics ---------------------------------------------------------------------------

export function BasicsStep({ onBack, onDone }: StepProps) {
  const { user, profile, refresh } = useMe();
  const [name, setName] = React.useState(profile.display_name ?? "");
  const [birthDate, setBirthDate] = React.useState(profile.birth_date ?? "");
  const [gender, setGender] = React.useState<Gender | "">(profile.gender ?? "");
  const [city, setCity] = React.useState(profile.city ?? "");
  const [coords, setCoords] = React.useState<Coordinates | null>(
    profile.lat !== null && profile.lng !== null ? { lat: Number(profile.lat), lng: Number(profile.lng) } : null,
  );
  const needsAgeConfirmation = !profile.age_confirmed_at;
  const [adult, setAdult] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [touchedDob, setTouchedDob] = React.useState(false);

  const dobProblem = birthDate ? birthDateProblem(birthDate) : null;
  const showDobProblem = touchedDob && dobProblem;

  async function submit() {
    setError(null);
    setTouchedDob(true);
    if (!name.trim()) return setError("Enter the name you want people to see.");
    const problem = birthDateProblem(birthDate);
    if (problem) return setError(problem);
    if (!gender) return setError("Choose your gender.");
    if (!city.trim()) return setError("Enter the city you live in.");
    if (needsAgeConfirmation && !adult) return setError("You need to confirm you are 18 or over to use AFTER.");
    setBusy(true);
    try {
      if (needsAgeConfirmation) await rpc("confirm_age");
      await updateProfile(user.id, {
        display_name: name.trim(),
        birth_date: birthDate,
        gender,
        city: city.trim(),
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        onboarding_step: nextStep(profile.onboarding_step, 1),
      });
      await refresh();
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <StepForm lede="Who you are, in the simplest terms. Only your name, age, gender and city appear on your profile." error={error} busy={busy} onBack={onBack} onSubmit={submit}>
      <Field label="Name" htmlFor="ob-name" hint="A first name or a name you choose.">
        <Input id="ob-name" autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} required />
      </Field>
      <Field
        label="Date of birth"
        htmlFor="ob-dob"
        error={showDobProblem ? dobProblem : null}
        hint="People see your age, never your birthday. This cannot be changed after you finish setting up."
      >
        <Input
          id="ob-dob"
          type="date"
          autoComplete="bday"
          min="1900-01-01"
          max={latestAdultBirthDate()}
          value={birthDate}
          aria-invalid={showDobProblem ? true : undefined}
          onChange={(e) => setBirthDate(e.target.value)}
          onBlur={() => setTouchedDob(true)}
          required
        />
      </Field>
      <GenderField id="ob-gender" value={gender} onChange={setGender} />
      <Field label="City" htmlFor="ob-city" hint="The city or town you want to meet people in.">
        <Input id="ob-city" autoComplete="address-level2" maxLength={80} value={city} onChange={(e) => setCity(e.target.value)} required />
      </Field>
      <LocationField hasLocation={coords !== null} onChange={setCoords} saveLabel="Continue" />

      <div className="rounded-control bg-sand/70 px-4 py-3.5 text-sm">
        <p className="font-medium">Your sign-in details</p>
        <dl className="mt-1.5 space-y-1 text-ink-soft">
          {user.email ? (
            <div className="flex flex-wrap gap-x-2">
              <dt>Email</dt>
              <dd className="break-all text-ink">{user.email}</dd>
            </div>
          ) : null}
          {user.phone ? (
            <div className="flex flex-wrap gap-x-2">
              <dt>Phone</dt>
              <dd className="text-ink">{user.phone.startsWith("+") ? user.phone : `+${user.phone}`}</dd>
            </div>
          ) : null}
        </dl>
        <p className="mt-1.5 text-ink-soft">Used to sign in and never shown to other people.</p>
      </div>

      {needsAgeConfirmation ? (
        <label className="flex cursor-pointer items-start gap-3 rounded-control border border-line bg-paper px-4 py-3.5">
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="mt-1 size-4 accent-wine" required />
          <span className="text-sm">I confirm I am 18 or over.</span>
        </label>
      ) : null}
    </StepForm>
  );
}

// ---- Step 2: profile --------------------------------------------------------------------------

interface InterestData {
  catalog: Interest[];
  mine: number[];
}

export function ProfileStep(props: StepProps) {
  const { user } = useMe();
  const query = useQuery<InterestData>(`onboarding-interests:${user.id}`, async () => {
    const [catalog, mine] = await Promise.all([loadInterestCatalog(), loadMyInterestIds(user.id)]);
    return { catalog, mine };
  });
  if (query.error && !query.data) return <ErrorState message={query.error} onRetry={() => void query.reload()} />;
  if (!query.data) return <PageSpinner label="Loading your profile" />;
  return <ProfileStepForm {...props} data={query.data} />;
}

function ProfileStepForm({ onBack, onDone, data }: StepProps & { data: InterestData }) {
  const { user, profile, refresh } = useMe();
  const [about, setAbout] = React.useState<AboutDraft>({
    bio: profile.bio ?? "", profession: profile.profession ?? "", education: profile.education ?? "",
  });
  const [saved, setSaved] = React.useState<number[]>(data.mine);
  const [selected, setSelected] = React.useState<number[]>(data.mine);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit() {
    setError(null);
    setBusy(true);
    try {
      const photos = await supabaseBrowser()
        .from("profile_photos")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("is_private", false)
        .eq("moderation_status", "approved");
      ensureOk(photos);
      if ((photos.count ?? 0) < 1) {
        setError("Add at least one public photo so people can see who they are talking to.");
        return;
      }
      await updateProfile(user.id, {
        bio: about.bio.trim() || null,
        profession: about.profession.trim() || null,
        education: about.education.trim() || null,
        onboarding_step: nextStep(profile.onboarding_step, 2),
      });
      await saveMyInterests(user.id, saved, selected);
      setSaved(selected);
      await refresh();
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <StepForm lede="Photos first, then a little about you. Everything except one public photo is optional." error={error} busy={busy} onBack={onBack} onSubmit={submit}>
      <section aria-labelledby="ob-photos">
        <h2 id="ob-photos" className="text-2xl">Photos</h2>
        <p className="mb-4 mt-1 text-sm text-ink-soft">Add at least one clear, recent photo of you. Photos save as soon as they upload.</p>
        <PhotoManager />
      </section>
      <section aria-labelledby="ob-about">
        <h2 id="ob-about" className="mb-4 text-2xl">About you</h2>
        <AboutFields idPrefix="ob" value={about} onChange={setAbout} />
      </section>
      <section aria-labelledby="ob-interests">
        <h2 id="ob-interests" className="text-2xl">Interests</h2>
        <p className="mb-4 mt-1 text-sm text-ink-soft">Three to ten works best. Shared interests are highlighted when someone views your profile.</p>
        <InterestsPicker idPrefix="ob-interest" interests={data.catalog} selected={selected} onChange={setSelected} max={10} />
      </section>
    </StepForm>
  );
}

// ---- Step 3: intentions -----------------------------------------------------------------------

export function IntentionsStep({ onBack, onDone }: StepProps) {
  const { user, profile, refresh } = useMe();
  const [intentions, setIntentions] = React.useState<Intention[]>(profile.intentions ?? []);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit() {
    setError(null);
    if (intentions.length === 0) return setError("Choose at least one thing you are open to.");
    setBusy(true);
    try {
      await updateProfile(user.id, { intentions, onboarding_step: nextStep(profile.onboarding_step, 3) });
      await refresh();
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <StepForm lede="Being clear early saves everyone time. These appear on your profile and you can change them whenever you like." error={error} busy={busy} onBack={onBack} onSubmit={submit}>
      <IntentionsField legend="I am open to" hint="Choose every one that fits." value={intentions} onChange={setIntentions} />
    </StepForm>
  );
}

// ---- Step 4: discovery preferences ------------------------------------------------------------

export function DiscoveryStep(props: StepProps) {
  const { user } = useMe();
  const query = useQuery<PrefsDraft>(`onboarding-prefs:${user.id}`, () => loadPreferences(user.id));
  if (query.error && !query.data) return <ErrorState message={query.error} onRetry={() => void query.reload()} />;
  if (!query.data) return <PageSpinner label="Loading your preferences" />;
  return <DiscoveryStepForm {...props} initial={query.data} />;
}

function DiscoveryStepForm({ onBack, onDone, initial }: StepProps & { initial: PrefsDraft }) {
  const { user, profile, refresh } = useMe();
  const [draft, setDraft] = React.useState<PrefsDraft>(initial);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit() {
    setError(null);
    const problem = validatePrefs(draft);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await savePreferences(user.id, draft);
      await updateProfile(user.id, { onboarding_step: nextStep(profile.onboarding_step, 4) });
      await refresh();
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <StepForm lede="This decides who appears in Discover. It is private, and you can loosen or tighten it later in Settings." error={error} busy={busy} onBack={onBack} onSubmit={submit}>
      <PreferencesFields idPrefix="ob-pref" value={draft} onChange={setDraft} hasLocation={profile.lat !== null && profile.lng !== null} />
    </StepForm>
  );
}

// ---- Step 5: privacy --------------------------------------------------------------------------

function stepForProblem(message: string): number | null {
  if (/18 or over|name, date of birth/i.test(message)) return 1;
  if (/photo/i.test(message)) return 2;
  if (/open to/i.test(message)) return 3;
  return null;
}

export function PrivacyStep({ onBack, goTo }: StepProps) {
  const { refresh } = useMe();
  const router = useRouter();
  const editor = useSettingsEditor();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function finish() {
    setError(null);
    setBusy(true);
    try {
      await rpc("complete_onboarding");
      // Recorded by the database function itself; this only forwards the event name.
      track("profile_completed");
      await refresh();
      router.replace("/discover");
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  const fixStep = error ? stepForProblem(error) : null;

  return (
    <StepForm
      lede="You decide what others can see. These take effect straight away and can be changed at any time in Settings."
      error={error}
      busy={busy}
      onBack={onBack}
      onSubmit={finish}
      submitLabel="Finish and start discovering"
      extraError={
        fixStep ? (
          <Button variant="outline" block onClick={() => goTo(fixStep)}>Go back to step {fixStep} to fix this</Button>
        ) : null
      }
    >
      <VisibilityCards editor={editor} name="ob-visibility" />
      <PrivacySwitches editor={editor} idPrefix="ob-privacy" />

      <section aria-labelledby="ob-private-photos" className="rounded-control bg-sand/70 px-4 py-4">
        <h2 id="ob-private-photos" className="flex items-center gap-2 text-xl">
          <Lock className="size-4 text-ink-soft" aria-hidden /> Private photos
        </h2>
        <p className="mt-1.5 text-sm text-ink-soft">
          Photos in your private album are hidden from everyone. A match can ask to see them, you choose who, and you can
          withdraw access whenever you like. You can add or move photos there once you finish, under Profile, then Edit profile.
        </p>
      </section>

      <section aria-labelledby="ob-blocked">
        <h2 id="ob-blocked" className="text-xl">Block people you already know</h2>
        <p className="mb-4 mt-1.5 text-sm text-ink-soft">
          Optional. Anyone who signs up with a blocked email or number will never be shown your profile. We keep a scrambled
          fingerprint, not the contact itself.
        </p>
        <BlockedContacts idPrefix="ob-blocked-contact" />
      </section>
    </StepForm>
  );
}
