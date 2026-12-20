"use client";

import * as React from "react";
import { BadgeCheck, Briefcase, GraduationCap, Heart, MapPin, MessageCircleHeart } from "lucide-react";
import { Chip } from "@/components/ui/chip";
import { Photo } from "@/components/app/photo";
import { ReportDialog } from "@/components/app/safety";
import { LikeSheet } from "@/components/profile/like-sheet";
import type { ItemLikeTarget } from "@/components/profile/types";
import { CHEMISTRY_CATEGORIES, INTENTIONS, labelFor } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { DiscoverProfile, ProfilePhoto, ProfilePromptView, ReportTarget } from "@/lib/types";

interface ProfileViewProps {
  profile: DiscoverProfile;
  /** The name is the page title on the full profile page and a section title in Discover. */
  headingLevel?: "h1" | "h2";
  /** Top-right corner of the lead photo (the "..." menu). */
  menu?: React.ReactNode;
  /** When given, every photo and prompt gets its own heart. Resolve once the like is saved. */
  onLikeItem?: (target: ItemLikeTarget, comment: string | null) => Promise<void>;
  /** Called after a photo report that also blocked the person. */
  onGone?: () => void;
  /** Extra blocks after the profile (for example the private album). */
  children?: React.ReactNode;
  className?: string;
}

type Block =
  | { kind: "photo"; photo: ProfilePhoto; index: number }
  | { kind: "prompt"; prompt: ProfilePromptView };

function listOf(items: string[]): string {
  if (typeof Intl !== "undefined" && "ListFormat" in Intl) {
    return new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(items);
  }
  return items.join(", ");
}

/**
 * The read-only profile: one long, quiet column of photographs and words.
 * Used by Discover (one person at a time) and by the full profile page.
 */
export function ProfileView({
  profile, headingLevel = "h2", menu, onLikeItem, onGone, children, className,
}: ProfileViewProps) {
  const [liking, setLiking] = React.useState<ItemLikeTarget | null>(null);
  const [report, setReport] = React.useState<ReportTarget | null>(null);

  const name = profile.display_name?.trim() || "This person";
  const photos = profile.photos.filter((p) => !p.is_private);
  const lead = photos[0] ?? null;
  const Heading = headingLevel;

  const blocks: Block[] = [];
  const rest = photos.slice(1);
  for (let i = 0; i < Math.max(rest.length, profile.prompts.length); i += 1) {
    const prompt = profile.prompts[i];
    const photo = rest[i];
    if (prompt) blocks.push({ kind: "prompt", prompt });
    if (photo) blocks.push({ kind: "photo", photo, index: i + 1 });
  }

  const place = [profile.city, profile.distance].filter((v): v is string => Boolean(v));
  const shared = profile.interests.filter((i) => i.shared);
  const canLike = Boolean(onLikeItem);

  const title = (
    <Heading className="text-[2.6rem] leading-[1.02] sm:text-5xl">
      <span className="break-words">{name}</span>
      {profile.age !== null ? <span className="font-normal opacity-90">, {profile.age}</span> : null}
      {profile.is_verified ? (
        <span role="img" aria-label="Photo verified" title="Photo verified" className="ml-2.5 inline-block align-middle">
          <BadgeCheck className="size-7 text-brass" strokeWidth={1.8} aria-hidden />
        </span>
      ) : null}
    </Heading>
  );

  return (
    <article aria-label={`${name}’s profile`} className={cn("space-y-7", className)}>
      {/* Lead photo with the name resting on its lower edge */}
      {lead ? (
        <div className="relative">
          <Photo
            path={lead.path}
            alt={`Photo 1 of ${name}`}
            eager
            className="aspect-[4/5] max-h-[calc(100svh-27rem)] min-h-72 w-full lg:max-h-[calc(100svh-13rem)] rounded-card shadow-card"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 rounded-b-card bg-gradient-to-t from-night/80 via-night/30 to-transparent"
          />
          <div className={cn("absolute inset-x-0 bottom-0 p-6 text-paper", canLike && "pr-24")}>{title}</div>
          {menu ? <div className="absolute right-4 top-4">{menu}</div> : null}
          {canLike ? (
            <ItemHeart
              label={`Like photo 1 of ${name}`}
              className="absolute bottom-5 right-5"
              onClick={() => setLiking({ type: "photo", photo: lead, index: 0 })}
            />
          ) : null}
        </div>
      ) : (
        <div className="relative rounded-card border border-line/70 bg-sand px-6 pb-6 pt-20">
          {title}
          {menu ? <div className="absolute right-4 top-4">{menu}</div> : null}
        </div>
      )}

      {/* The essentials */}
      <div className="space-y-5 px-1">
        {place.length > 0 || profile.active_recently === true || profile.profession || profile.education ? (
          <ul className="space-y-2 text-[0.95rem] text-ink-soft">
            {place.length > 0 || profile.active_recently === true ? (
              <li className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                {place.length > 0 ? (
                  <span className="inline-flex items-center gap-2">
                    <MapPin className="size-4 shrink-0 text-ink-faint" aria-hidden />
                    <span>{place.join(" · ")}</span>
                  </span>
                ) : null}
                {profile.active_recently === true ? (
                  <span className="inline-flex items-center gap-1.5 text-ok">
                    <span aria-hidden className="size-1.5 rounded-full bg-ok" />
                    Active recently
                  </span>
                ) : null}
              </li>
            ) : null}
            {profile.profession ? (
              <li className="flex items-center gap-2">
                <Briefcase className="size-4 shrink-0 text-ink-faint" aria-hidden />
                <span>{profile.profession}</span>
              </li>
            ) : null}
            {profile.education ? (
              <li className="flex items-center gap-2">
                <GraduationCap className="size-4 shrink-0 text-ink-faint" aria-hidden />
                <span>{profile.education}</span>
              </li>
            ) : null}
          </ul>
        ) : null}

        {profile.intentions.length > 0 ? (
          <div>
            <h3 className="sr-only">Looking for</h3>
            <ul className="flex flex-wrap gap-2">
              {profile.intentions.map((value) => (
                <li key={value}>
                  <Chip tone="wine">{labelFor(INTENTIONS, value)}</Chip>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {profile.bio ? (
          <p className="whitespace-pre-line text-[1.08rem] leading-relaxed text-ink">{profile.bio}</p>
        ) : null}
      </div>

      {/* Photographs and prompts, alternating */}
      {blocks.map((block) =>
        block.kind === "prompt" ? (
          <figure
            key={`prompt-${block.prompt.id}`}
            className={cn("relative rounded-card border border-line/70 bg-paper px-6 pt-7", canLike ? "pb-20" : "pb-8")}
          >
            <figcaption className="text-sm text-ink-soft">{block.prompt.prompt}</figcaption>
            <blockquote className="display mt-3 whitespace-pre-line break-words text-[1.75rem] leading-[1.18] sm:text-[2rem]">
              {block.prompt.answer}
            </blockquote>
            {canLike ? (
              <ItemHeart
                label={`Like ${name}’s answer to “${block.prompt.prompt}”`}
                className="absolute bottom-5 right-5 border border-line/70"
                onClick={() => setLiking({ type: "prompt", prompt: block.prompt })}
              />
            ) : null}
          </figure>
        ) : (
          <div key={`photo-${block.photo.id}`} className="relative">
            <Photo
              path={block.photo.path}
              alt={`Photo ${block.index + 1} of ${name}`}
              className="aspect-[4/5] w-full rounded-card"
            />
            {canLike ? (
              <ItemHeart
                label={`Like photo ${block.index + 1} of ${name}`}
                className="absolute bottom-5 right-5"
                onClick={() => setLiking({ type: "photo", photo: block.photo, index: block.index })}
              />
            ) : null}
          </div>
        ),
      )}

      {profile.interests.length > 0 ? (
        <section className="px-1">
          <h3 className="text-2xl">Interests</h3>
          {shared.length > 0 ? (
            <p className="mt-1.5 text-[0.95rem] text-wine-deep">You both like {listOf(shared.map((i) => i.name))}</p>
          ) : null}
          <ul className="mt-4 flex flex-wrap gap-2">
            {profile.interests.map((interest) => (
              <li key={interest.id}>
                <Chip tone={interest.shared ? "shared" : "plain"}>
                  {interest.name}
                  {interest.shared ? <span className="sr-only"> (you both like this)</span> : null}
                </Chip>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {profile.chemistry.length > 0 ? (
        <section className="px-1">
          <h3 className="text-2xl">In their words</h3>
          <dl className="mt-2 divide-y divide-line/70">
            {profile.chemistry.map((item) => (
              <div key={item.question_id} className="py-4">
                <dt className="text-sm text-ink-soft">
                  <span className="mr-2 text-[0.7rem] uppercase tracking-[0.14em] text-ink-faint">
                    {labelFor(CHEMISTRY_CATEGORIES, item.category)}
                  </span>
                  <span className="block pt-0.5">{item.question}</span>
                </dt>
                <dd className="display mt-1 text-xl leading-snug">{item.answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {profile.shared_answers.length > 0 ? (
        <section className="rounded-card bg-blush/55 px-6 py-7">
          <h3 className="text-2xl">Things you have in common</h3>
          <p className="mt-1.5 text-sm text-ink-soft">
            Conversation starters based on answers you both gave. They are a place to begin, not a measure of anything.
          </p>
          <ul className="mt-5 space-y-5">
            {profile.shared_answers.map((item) => (
              <li key={item.question_id} className="border-l-2 border-wine/40 pl-4">
                <p className="text-sm text-ink-soft">{item.question}</p>
                <p className="mt-0.5 font-medium text-ink">You both said: {item.answer}</p>
                {item.starter ? (
                  <p className="display mt-2 flex gap-2 text-lg leading-snug text-wine-deep">
                    <MessageCircleHeart className="mt-1 size-4 shrink-0" aria-hidden />
                    <span>
                      <span className="sr-only">Conversation starter: </span>
                      {item.starter}
                    </span>
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {children}

      {onLikeItem ? (
        <LikeSheet
          name={name}
          target={liking}
          onOpenChange={(open) => {
            if (!open) setLiking(null);
          }}
          onSend={onLikeItem}
          onReportPhoto={(photoId) => {
            setLiking(null);
            setReport({ userId: profile.id, userName: profile.display_name, type: "photo", id: photoId });
          }}
        />
      ) : null}
      <ReportDialog
        target={report}
        onOpenChange={(open) => {
          if (!open) setReport(null);
        }}
        onDone={(blocked) => {
          if (blocked) onGone?.();
        }}
      />
    </article>
  );
}

function ItemHeart({ label, className, onClick }: { label: string; className?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "grid size-12 place-items-center rounded-full bg-paper text-wine shadow-float",
        "transition-transform duration-150 hover:scale-105 active:scale-95",
        className,
      )}
    >
      <Heart className="size-[1.35rem]" strokeWidth={1.8} aria-hidden />
    </button>
  );
}
