import * as React from "react";
import { AD_CATEGORIES, INTENTIONS, labelFor } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { PersonalAd } from "@/lib/types";
import { ageRangeLabel } from "@/components/ads/ad-utils";

interface AdNoticeProps {
  ad: PersonalAd;
  /** Small line beside the category, e.g. "Posted 2 days ago". */
  meta?: React.ReactNode;
  /** Top-right slot: the "..." menu or a status chip. */
  corner?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

/**
 * One personal ad, set like a small printed notice: a category line, a serif headline,
 * a few lines of text and a quiet column of particulars.
 */
export function AdNotice({ ad, meta, corner, footer, className }: AdNoticeProps) {
  const where = ad.area ? `${ad.city}, around ${ad.area}` : ad.city;
  return (
    <article
      aria-labelledby={`ad-${ad.id}-title`}
      className={cn("rounded-card border border-line/70 bg-paper px-5 pb-5 pt-4 sm:px-7 sm:pb-6 sm:pt-5", className)}
    >
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p className="min-w-0 text-[0.72rem] font-medium uppercase tracking-[0.16em] text-wine">
          {labelFor(AD_CATEGORIES, ad.category)}
          {meta ? <span className="ml-2 font-normal normal-case tracking-normal text-ink-faint">{meta}</span> : null}
        </p>
        {corner ? <div className="-mr-2 shrink-0">{corner}</div> : null}
      </div>

      <h2 id={`ad-${ad.id}-title`} className="mt-1 break-words text-[1.6rem] sm:text-[1.8rem]">
        {ad.title}
      </h2>
      <p className="mt-3 max-w-prose whitespace-pre-line break-words leading-relaxed text-ink-soft">{ad.description}</p>

      <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 border-t border-line/70 pt-4 text-[0.92rem]">
        <Particular term="Where">
          {where} <span className="text-ink-faint">(approximate)</span>
        </Particular>
        <Particular term="When">{ad.availability}</Particular>
        <Particular term="Hoping for">{labelFor(INTENTIONS, ad.intention)}</Particular>
        <Particular term="Ages">{ageRangeLabel(ad.min_age, ad.max_age)}</Particular>
      </dl>

      {footer ? <div className="mt-5">{footer}</div> : null}
    </article>
  );
}

function Particular({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="pt-[0.2rem] text-[0.7rem] uppercase tracking-[0.14em] text-ink-faint">{term}</dt>
      <dd className="min-w-0 break-words text-ink">{children}</dd>
    </>
  );
}

export function AdNoticeSkeleton() {
  return (
    <div aria-hidden className="rounded-card border border-line/70 bg-paper px-5 pb-6 pt-6 sm:px-7">
      <div className="h-3 w-24 animate-pulse rounded-full bg-sand" />
      <div className="mt-4 h-7 w-3/4 animate-pulse rounded-control bg-sand" />
      <div className="mt-4 space-y-2">
        <div className="h-4 w-full animate-pulse rounded-full bg-sand" />
        <div className="h-4 w-11/12 animate-pulse rounded-full bg-sand" />
        <div className="h-4 w-2/3 animate-pulse rounded-full bg-sand" />
      </div>
      <div className="mt-6 flex items-center gap-3 border-t border-line/70 pt-4">
        <div className="size-9 animate-pulse rounded-full bg-sand" />
        <div className="h-4 w-32 animate-pulse rounded-full bg-sand" />
      </div>
    </div>
  );
}
