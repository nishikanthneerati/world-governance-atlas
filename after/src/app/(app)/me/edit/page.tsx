"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useMe } from "@/components/app/auth-provider";
import { useQuery } from "@/components/app/use-rpc";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { Field, FormError, FormNotice, Input } from "@/components/ui/field";
import { Page, PageHeader, Section } from "@/components/ui/page";
import {
  loadInterestCatalog, loadMyInterestIds, saveMyInterests, updateProfile, type ProfilePatch,
} from "@/components/profile-editor/data";
import {
  AboutFields, GenderField, IntentionsField, LocationField, type AboutDraft, type Coordinates,
} from "@/components/profile-editor/fields";
import { InterestsPicker } from "@/components/profile-editor/interests-picker";
import { PhotoManager } from "@/components/profile-editor/photo-manager";
import { PromptsEditor } from "@/components/profile-editor/prompts-editor";
import type { Gender, Intention } from "@/lib/constants";
import { errorMessage, formatDate } from "@/lib/utils";
import type { Interest } from "@/lib/types";

/** Shared save state for one section: busy, inline error, inline confirmation and a toast. */
function useSectionSave() {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);

  const run = React.useCallback(async (work: () => Promise<void>, message: string) => {
    setError(null);
    setSaved(false);
    setBusy(true);
    try {
      await work();
      setSaved(true);
      toast.success(message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }, []);

  const fail = React.useCallback((message: string) => {
    setSaved(false);
    setError(message);
  }, []);
  const dirty = React.useCallback(() => setSaved(false), []);

  return { busy, error, saved, run, fail, dirty };
}

function SaveRow({ state, label }: { state: ReturnType<typeof useSectionSave>; label: string }) {
  return (
    <div className="mt-5 space-y-3">
      <FormError message={state.error} />
      {state.saved ? <FormNotice>Saved.</FormNotice> : null}
      <Button type="submit" loading={state.busy}>{label}</Button>
    </div>
  );
}

function BasicsSection() {
  const { user, profile, refresh } = useMe();
  const state = useSectionSave();
  const [name, setName] = React.useState(profile.display_name ?? "");
  const [gender, setGender] = React.useState<Gender | "">(profile.gender ?? "");
  const [city, setCity] = React.useState(profile.city ?? "");
  const [coords, setCoords] = React.useState<Coordinates | null>(
    profile.lat !== null && profile.lng !== null ? { lat: Number(profile.lat), lng: Number(profile.lng) } : null,
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return state.fail("Enter the name you want people to see.");
    if (!gender) return state.fail("Choose your gender.");
    if (!city.trim()) return state.fail("Enter the city you live in.");
    const patch: ProfilePatch = {
      display_name: name.trim(), gender, city: city.trim(), lat: coords?.lat ?? null, lng: coords?.lng ?? null,
    };
    void state.run(async () => {
      await updateProfile(user.id, patch);
      await refresh();
    }, "Basics saved");
  }

  return (
    <Section title="Basics">
      <form onSubmit={submit} noValidate onChange={state.dirty}>
        <div className="space-y-4">
          <Field label="Name" htmlFor="edit-name">
            <Input id="edit-name" autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Field
            label="Date of birth"
            htmlFor="edit-dob"
            hint="This cannot be changed. If it is wrong, contact support. People see your age, never your birthday."
          >
            <Input id="edit-dob" value={profile.birth_date ? formatDate(profile.birth_date + "T00:00:00") : "Not set"} readOnly aria-readonly className="bg-sand/60 text-ink-soft" />
          </Field>
          <GenderField id="edit-gender" value={gender} onChange={setGender} />
          <Field label="City" htmlFor="edit-city">
            <Input id="edit-city" autoComplete="address-level2" maxLength={80} value={city} onChange={(e) => setCity(e.target.value)} required />
          </Field>
          <LocationField
            hasLocation={coords !== null}
            saveLabel="Save basics"
            onChange={(c) => {
              setCoords(c);
              state.dirty();
            }}
          />
        </div>
        <SaveRow state={state} label="Save basics" />
      </form>
    </Section>
  );
}

function AboutSection() {
  const { user, profile, refresh } = useMe();
  const state = useSectionSave();
  const [about, setAbout] = React.useState<AboutDraft>({
    bio: profile.bio ?? "", profession: profile.profession ?? "", education: profile.education ?? "",
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    void state.run(async () => {
      await updateProfile(user.id, {
        bio: about.bio.trim() || null,
        profession: about.profession.trim() || null,
        education: about.education.trim() || null,
      });
      await refresh();
    }, "About you saved");
  }

  return (
    <Section title="About you">
      <form onSubmit={submit} noValidate>
        <AboutFields
          idPrefix="edit"
          value={about}
          onChange={(v) => {
            setAbout(v);
            state.dirty();
          }}
        />
        <SaveRow state={state} label="Save about you" />
      </form>
    </Section>
  );
}

function IntentionsSection() {
  const { user, profile, refresh } = useMe();
  const state = useSectionSave();
  const [intentions, setIntentions] = React.useState<Intention[]>(profile.intentions ?? []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (intentions.length === 0) return state.fail("Choose at least one thing you are open to.");
    void state.run(async () => {
      await updateProfile(user.id, { intentions });
      await refresh();
    }, "Intentions saved");
  }

  return (
    <Section title="Dating intentions" description="Shown on your profile, so people know where you stand.">
      <form onSubmit={submit} noValidate>
        <IntentionsField
          legend="I am open to"
          value={intentions}
          onChange={(v) => {
            setIntentions(v);
            state.dirty();
          }}
        />
        <SaveRow state={state} label="Save intentions" />
      </form>
    </Section>
  );
}

interface InterestData {
  catalog: Interest[];
  mine: number[];
}

function InterestsSection() {
  const { user } = useMe();
  const query = useQuery<InterestData>(`edit-interests:${user.id}`, async () => {
    const [catalog, mine] = await Promise.all([loadInterestCatalog(), loadMyInterestIds(user.id)]);
    return { catalog, mine };
  });
  return (
    <Section title="Interests" description="Three to ten works best. Shared interests are highlighted to people who view your profile.">
      {query.error && !query.data ? (
        <p role="alert" className="text-sm text-danger">
          Your interests did not load.{" "}
          <button type="button" className="underline underline-offset-4" onClick={() => void query.reload()}>Try again</button>
        </p>
      ) : !query.data ? (
        <div className="space-y-3" role="status" aria-label="Loading interests">
          <Skeleton className="h-11" />
          <Skeleton className="h-11" />
        </div>
      ) : (
        <InterestsForm userId={user.id} data={query.data} />
      )}
    </Section>
  );
}

function InterestsForm({ userId, data }: { userId: string; data: InterestData }) {
  const state = useSectionSave();
  const [stored, setStored] = React.useState<number[]>(data.mine);
  const [selected, setSelected] = React.useState<number[]>(data.mine);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    void state.run(async () => {
      await saveMyInterests(userId, stored, selected);
      setStored(selected);
    }, "Interests saved");
  }

  return (
    <form onSubmit={submit} noValidate>
      <InterestsPicker
        idPrefix="edit-interest"
        interests={data.catalog}
        selected={selected}
        max={10}
        onChange={(ids) => {
          setSelected(ids);
          state.dirty();
        }}
      />
      <SaveRow state={state} label="Save interests" />
    </form>
  );
}

export default function EditProfilePage() {
  const { user } = useMe();
  return (
    <Page>
      <PageHeader
        title="Edit profile"
        back="/me"
        backLabel="Profile"
        lede="Each section saves on its own. Photos and prompts save as soon as you change them."
        action={
          <Button asChild variant="outline" size="sm" className="h-11">
            <Link href={`/profile/${user.id}`}>Preview</Link>
          </Button>
        }
      />
      <div className="space-y-5">
        <div id="photos" className="scroll-mt-20">
          <Section title="Photos">
            <PhotoManager />
          </Section>
        </div>
        <div id="basics" className="scroll-mt-20"><BasicsSection /></div>
        <div id="about" className="scroll-mt-20"><AboutSection /></div>
        <div id="intentions" className="scroll-mt-20"><IntentionsSection /></div>
        <div id="prompts" className="scroll-mt-20">
          <Section title="Prompts" description="Up to three. They give people something specific to reply to.">
            <PromptsEditor />
          </Section>
        </div>
        <div id="interests" className="scroll-mt-20"><InterestsSection /></div>
      </div>
    </Page>
  );
}
