"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ChoiceChip } from "@/components/ui/chip";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/field";
import { useMe } from "@/components/app/auth-provider";
import { AD_DURATIONS, hasExpired, isoDaysFromNow, mayBeHeldForReview, type AdDuration } from "@/components/ads/ad-utils";
import { track } from "@/lib/analytics";
import {
  AD_CATEGORIES, AVAILABILITY_SUGGESTIONS, INTENTIONS, type AdCategory, type Intention,
} from "@/lib/constants";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage, formatDate } from "@/lib/utils";
import type { MyAd, PersonalAd } from "@/lib/types";

export type EditableAd = PersonalAd & Pick<MyAd, "is_active" | "moderation_status">;

const LIMITS = { title: [3, 80], description: [10, 600], city: [1, 80], area: 60, availability: [1, 80], minAge: 18, maxAge: 99 } as const;

interface Values {
  title: string;
  description: string;
  category: AdCategory | "";
  city: string;
  area: string;
  availability: string;
  minAge: string;
  maxAge: string;
  intention: Intention | "";
  duration: AdDuration | "keep";
}

type FieldName = "title" | "description" | "category" | "city" | "area" | "availability" | "ages" | "intention";
type Errors = Partial<Record<FieldName, string>>;

const FIELD_ORDER: Array<{ name: FieldName; id: string }> = [
  { name: "title", id: "ad-title" },
  { name: "description", id: "ad-description" },
  { name: "category", id: "ad-category" },
  { name: "city", id: "ad-city" },
  { name: "area", id: "ad-area" },
  { name: "availability", id: "ad-availability" },
  { name: "ages", id: "ad-min-age" },
  { name: "intention", id: "ad-intention" },
];

function wholeNumber(value: string): number | null {
  return /^\d{1,3}$/.test(value.trim()) ? Number(value.trim()) : null;
}

function validate(v: Values): Errors {
  const errors: Errors = {};
  const title = v.title.trim();
  const description = v.description.trim();
  const city = v.city.trim();
  const availability = v.availability.trim();

  if (title.length < LIMITS.title[0]) errors.title = "Give your ad a headline of at least 3 characters.";
  else if (title.length > LIMITS.title[1]) errors.title = "Keep the headline to 80 characters.";

  if (description.length < LIMITS.description[0]) errors.description = "Write at least 10 characters about what you have in mind.";
  else if (description.length > LIMITS.description[1]) errors.description = "Keep the description to 600 characters.";

  if (!v.category) errors.category = "Choose the category that fits best.";

  if (city.length < LIMITS.city[0]) errors.city = "Enter the city this is for.";
  else if (city.length > LIMITS.city[1]) errors.city = "Keep the city to 80 characters.";

  if (v.area.trim().length > LIMITS.area) errors.area = "Keep the area to 60 characters.";

  if (availability.length < LIMITS.availability[0]) errors.availability = "Say roughly when you are free.";
  else if (availability.length > LIMITS.availability[1]) errors.availability = "Keep this to 80 characters.";

  const min = wholeNumber(v.minAge);
  const max = wholeNumber(v.maxAge);
  if (min === null || max === null) errors.ages = "Enter both ages as whole numbers.";
  else if (min < LIMITS.minAge) errors.ages = "The youngest age must be 18 or over. AFTER is for adults only.";
  else if (max > LIMITS.maxAge) errors.ages = "The oldest age can be 99 at most.";
  else if (min > max) errors.ages = "The youngest age cannot be higher than the oldest.";

  if (!v.intention) errors.intention = "Choose what you are hoping for.";
  return errors;
}

export function AdForm({ ad }: { ad?: EditableAd }) {
  const router = useRouter();
  const { user, profile } = useMe();
  const editing = Boolean(ad);

  const [values, setValues] = React.useState<Values>(() => ({
    title: ad?.title ?? "",
    description: ad?.description ?? "",
    category: ad?.category ?? "",
    city: ad?.city ?? profile.city ?? "",
    area: ad?.area ?? "",
    availability: ad?.availability ?? "",
    minAge: String(ad?.min_age ?? LIMITS.minAge),
    maxAge: String(Math.min(ad?.max_age ?? LIMITS.maxAge, LIMITS.maxAge)),
    intention: ad?.intention ?? profile.intentions[0] ?? "",
    duration: ad ? "keep" : 14,
  }));
  const [submitted, setSubmitted] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const errors = submitted ? validate(values) : {};
  const set = <K extends keyof Values>(name: K, value: Values[K]) => setValues((prev) => ({ ...prev, [name]: value }));

  const reviewWarning = mayBeHeldForReview(`${values.title} ${values.description} ${values.area} ${values.availability}`);
  const alreadyEnded = ad ? hasExpired(ad.expires_at) : false;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    setServerError(null);
    const found = validate(values);
    const firstInvalid = FIELD_ORDER.find((f) => found[f.name]);
    if (firstInvalid) {
      document.getElementById(firstInvalid.id)?.focus();
      return;
    }
    if (!values.category || !values.intention) return;

    const fields = {
      title: values.title.trim(),
      description: values.description.trim(),
      category: values.category,
      city: values.city.trim(),
      area: values.area.trim() || null,
      availability: values.availability.trim(),
      min_age: Number(values.minAge),
      max_age: Number(values.maxAge),
      intention: values.intention,
      ...(values.duration === "keep" ? {} : { expires_at: isoDaysFromNow(values.duration) }),
    };

    setBusy(true);
    try {
      const supabase = supabaseBrowser();
      const request = ad
        ? supabase.from("personal_ads").update(fields).eq("id", ad.id)
        : supabase.from("personal_ads").insert({ ...fields, user_id: user.id, is_active: true });
      const { data, error } = await request.select("moderation_status").single();
      if (error) throw error;
      const held = (data as Pick<MyAd, "moderation_status">).moderation_status === "pending_review";
      if (!ad) track("personal_ad_published", { category: fields.category });
      if (held) toast.success("Saved. A moderator will check your ad before it goes live.");
      else toast.success(ad ? "Your changes are saved" : "Your ad is live");
      router.push("/ads?tab=mine");
    } catch (err) {
      setServerError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-6">
      <div className="space-y-5 rounded-card border border-line/70 bg-paper p-5 sm:p-7">
        <Field
          label="Headline"
          htmlFor="ad-title"
          counter={`${values.title.length}/${LIMITS.title[1]}`}
          error={errors.title}
        >
          <Input
            id="ad-title"
            value={values.title}
            maxLength={LIMITS.title[1]}
            onChange={(e) => set("title", e.target.value)}
            aria-invalid={Boolean(errors.title)}
            placeholder="A long walk and a longer lunch"
            className="display h-14 text-xl"
          />
        </Field>

        <Field
          label="What you have in mind"
          htmlFor="ad-description"
          counter={`${values.description.length}/${LIMITS.description[1]}`}
          error={errors.description}
          hint="A few lines: the plan, the mood, the kind of company you would enjoy."
        >
          <Textarea
            id="ad-description"
            value={values.description}
            maxLength={LIMITS.description[1]}
            rows={6}
            onChange={(e) => set("description", e.target.value)}
            aria-invalid={Boolean(errors.description)}
          />
        </Field>

        {reviewWarning ? (
          <p role="status" className="rounded-control border border-warn/30 bg-warn/5 px-4 py-3 text-sm leading-relaxed text-ink">
            <span className="font-medium text-warn">Ads with contact details or payment mentions are held for review.</span>{" "}
            Your text looks like it may include a link, an email, a phone number, another app or a mention of money. You can
            still post it, but a moderator will check it before anyone sees it.
          </p>
        ) : null}

        <Field label="Category" htmlFor="ad-category" error={errors.category}>
          <Select
            id="ad-category"
            value={values.category}
            onChange={(e) => set("category", e.target.value as AdCategory | "")}
            aria-invalid={Boolean(errors.category)}
          >
            <option value="" disabled>Choose a category</option>
            {AD_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="space-y-5 rounded-card border border-line/70 bg-paper p-5 sm:p-7">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="City" htmlFor="ad-city" error={errors.city}>
            <Input
              id="ad-city"
              value={values.city}
              maxLength={LIMITS.city[1]}
              autoComplete="address-level2"
              onChange={(e) => set("city", e.target.value)}
              aria-invalid={Boolean(errors.city)}
            />
          </Field>
          <Field
            label="Area"
            htmlFor="ad-area"
            optional
            error={errors.area}
            hint="A neighbourhood at most. Never your address."
          >
            <Input
              id="ad-area"
              value={values.area}
              maxLength={LIMITS.area}
              autoComplete="off"
              onChange={(e) => set("area", e.target.value)}
              aria-invalid={Boolean(errors.area)}
            />
          </Field>
        </div>

        <Field label="When you are free" htmlFor="ad-availability" error={errors.availability}>
          <Input
            id="ad-availability"
            value={values.availability}
            maxLength={LIMITS.availability[1]}
            onChange={(e) => set("availability", e.target.value)}
            aria-invalid={Boolean(errors.availability)}
            placeholder="Saturday afternoon"
          />
          <div role="group" aria-label="Suggestions for when you are free" className="flex flex-wrap gap-2 pt-1">
            {AVAILABILITY_SUGGESTIONS.map((s) => (
              <ChoiceChip key={s} selected={values.availability.trim() === s} onClick={() => set("availability", s)}>
                {s}
              </ChoiceChip>
            ))}
          </div>
        </Field>

        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium text-ink">Preferred age range</legend>
          <div className="flex items-center gap-3">
            <div className="w-24">
              <label htmlFor="ad-min-age" className="sr-only">Youngest age</label>
              <Input
                id="ad-min-age"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={3}
                value={values.minAge}
                onChange={(e) => set("minAge", e.target.value.replace(/\D/g, ""))}
                aria-invalid={Boolean(errors.ages)}
                aria-describedby={errors.ages ? "ad-ages-error" : "ad-ages-hint"}
                className="text-center tabular-nums"
              />
            </div>
            <span className="text-ink-soft">to</span>
            <div className="w-24">
              <label htmlFor="ad-max-age" className="sr-only">Oldest age</label>
              <Input
                id="ad-max-age"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={3}
                value={values.maxAge}
                onChange={(e) => set("maxAge", e.target.value.replace(/\D/g, ""))}
                aria-invalid={Boolean(errors.ages)}
                aria-describedby={errors.ages ? "ad-ages-error" : "ad-ages-hint"}
                className="text-center tabular-nums"
              />
            </div>
          </div>
          {errors.ages ? (
            <p id="ad-ages-error" role="alert" className="text-sm text-danger">{errors.ages}</p>
          ) : (
            <p id="ad-ages-hint" className="text-sm text-ink-soft">Your ad is only shown to people in this range. 18 to 99 means any age.</p>
          )}
        </fieldset>

        <Field label="What you are hoping for" htmlFor="ad-intention" error={errors.intention}>
          <Select
            id="ad-intention"
            value={values.intention}
            onChange={(e) => set("intention", e.target.value as Intention | "")}
            aria-invalid={Boolean(errors.intention)}
          >
            <option value="" disabled>Choose one</option>
            {INTENTIONS.map((i) => (
              <option key={i.value} value={i.value}>{i.label}</option>
            ))}
          </Select>
        </Field>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-ink">{editing ? "How long it stays up" : "How long to run it"}</legend>
          <div className="flex flex-wrap gap-2">
            {ad ? (
              <ChoiceChip selected={values.duration === "keep"} onClick={() => set("duration", "keep")}>
                {alreadyEnded ? "Leave it ended" : `Keep ${formatDate(ad.expires_at)}`}
              </ChoiceChip>
            ) : null}
            {AD_DURATIONS.map((d) => (
              <ChoiceChip key={d} selected={values.duration === d} onClick={() => set("duration", d)}>
                {editing ? `${d} days from today` : `${d} days`}
              </ChoiceChip>
            ))}
          </div>
          <p className="text-sm text-ink-soft">
            {ad && values.duration === "keep" && alreadyEnded
              ? "This ad has ended. Choose a number of days to show it again."
              : "Ads come down on their own when the time is up. You can pause, extend or delete yours whenever you like."}
          </p>
        </fieldset>
      </div>

      <aside aria-labelledby="ad-rules-title" className="rounded-card bg-sand/60 p-5 sm:p-7">
        <h2 id="ad-rules-title" className="text-xl">Before you post</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[0.95rem] text-ink-soft marker:text-wine">
          <li>No solicitation: nothing offered or asked for in exchange for money or gifts.</li>
          <li>No contact details: no phone numbers, emails, links or other apps. Talk here once you match.</li>
          <li>No explicit content.</li>
          <li>Nothing illegal.</li>
        </ul>
        <p className="mt-3 text-sm text-ink-soft">
          Every ad is screened when you save it. Read the full{" "}
          <Link href="/guidelines" className="font-medium text-wine underline underline-offset-4">community guidelines</Link>.
        </p>
      </aside>

      <div className="space-y-3">
        <FormError message={serverError} />
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button type="submit" loading={busy} block>{editing ? "Save changes" : "Publish ad"}</Button>
          <Button asChild variant="outline" block>
            <Link href={editing ? "/ads?tab=mine" : "/ads"}>Cancel</Link>
          </Button>
        </div>
      </div>
    </form>
  );
}
