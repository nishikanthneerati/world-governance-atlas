"use client";

import * as React from "react";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/app/photo";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/field";
import { ACCOUNT_STATUSES, labelFor } from "@/lib/constants";
import type { ProfileCard } from "@/lib/types";
import { cn, errorMessage } from "@/lib/utils";

export const card = "rounded-card border border-line/70 bg-paper";

const nf = new Intl.NumberFormat("en");

export function num(n: number | null | undefined): string {
  return nf.format(n ?? 0);
}

/** Share of a whole as a rounded percentage, or a dash when there is no whole. */
export function pct(part: number, whole: number): string {
  if (!whole) return "–";
  const p = (part / whole) * 100;
  return `${p > 0 && p < 1 ? "<1" : Math.round(p)}%`;
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "–";
  return new Date(iso).toLocaleString([], { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Format a `YYYY-MM-DD` day in local terms without shifting it across time zones. */
export function shortDay(day: string): string {
  return new Date(`${day.slice(0, 10)}T00:00:00`).toLocaleDateString([], { day: "numeric", month: "short" });
}

/** snake_case identifiers from the database as readable words. */
export function humanize(value: string | null | undefined): string {
  if (!value) return "";
  const s = value.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const STATUS_TONE = {
  active: "ok",
  under_review: "warn",
  restricted: "warn",
  suspended: "danger",
  banned: "danger",
} as const;

export function StatusChip({ status, className }: { status: string | null | undefined; className?: string }) {
  const tone = status && status in STATUS_TONE ? STATUS_TONE[status as keyof typeof STATUS_TONE] : "plain";
  return <Chip tone={tone} className={className}>{labelFor(ACCOUNT_STATUSES, status) || "Unknown"}</Chip>;
}

export function VerifiedMark({ verified }: { verified: boolean }) {
  if (!verified) return null;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-ok">
      <BadgeCheck className="size-4" aria-hidden />
      Verified
    </span>
  );
}

/** A person, linked to their admin page. `person` is null when the account no longer exists. */
export function PersonCard({
  role, person, status, note,
}: { role: string; person: ProfileCard | null; status?: string | null; note?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-control border border-line/70 bg-ivory/60 p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-faint">{role}</p>
      {person ? (
        <Link href={`/admin/users/${person.id}`} className="mt-2 flex min-h-11 items-center gap-3 rounded-control hover:bg-sand/60">
          <Avatar path={person.photo_path} name={person.display_name} size="sm" />
          <span className="min-w-0">
            <span className="block truncate font-medium text-ink">
              {person.display_name || "No name"}
              {person.age != null ? <span className="font-normal text-ink-soft">, {person.age}</span> : null}
            </span>
            <span className="block truncate text-sm text-ink-soft">{person.city || "No city"}</span>
          </span>
        </Link>
      ) : (
        <p className="mt-2 text-sm text-ink-soft">Account deleted</p>
      )}
      {person && (status || person.is_verified || note) ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {status ? <StatusChip status={status} /> : null}
          <VerifiedMark verified={person.is_verified} />
          {note}
        </div>
      ) : null}
    </div>
  );
}

export function FilterTabs<T extends string>({
  label, value, onChange, options,
}: { label: string; value: T; onChange: (value: T) => void; options: ReadonlyArray<{ value: T; label: string }> }) {
  return (
    <div role="group" aria-label={label} className="-mx-5 mb-5 overflow-x-auto px-5 sm:mx-0 sm:px-0 [scrollbar-width:none]">
      <div className="flex w-max gap-1.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex h-11 items-center whitespace-nowrap rounded-full border px-4 text-sm transition-colors",
              value === o.value ? "border-wine bg-wine text-paper" : "border-line bg-paper text-ink hover:border-ink-faint",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export interface ReasonRequest {
  title: string;
  description?: string;
  /** Label of the text box. */
  label: string;
  required: boolean;
  confirmLabel: string;
  destructive?: boolean;
  successMessage: string;
  run: (text: string) => Promise<void>;
}

/**
 * Confirmation dialog that collects a written reason or note. Pass `request` to open it.
 * Stays open and shows the server's message if the action fails.
 */
export function ReasonDialog({ request, onClose }: { request: ReasonRequest | null; onClose: () => void }) {
  return (
    <Dialog open={request !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      {request ? <ReasonForm key={request.title} request={request} onClose={onClose} /> : null}
    </Dialog>
  );
}

function ReasonForm({ request, onClose }: { request: ReasonRequest; onClose: () => void }) {
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const id = React.useId();
  const trimmed = text.trim();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (request.required && !trimmed) {
      setError("Write a reason for the record.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await request.run(trimmed);
      toast.success(request.successMessage);
      onClose();
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogContent title={request.title} description={request.description} variant="sheet">
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <Field label={request.label} htmlFor={id} optional={!request.required} error={error}
          hint="Kept in the moderation record and the audit log.">
          <Textarea
            id={id}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            required={request.required}
            aria-invalid={error ? true : undefined}
          />
        </Field>
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button type="submit" variant={request.destructive ? "danger" : "primary"} loading={busy}
            disabled={request.required && !trimmed} block>
            {request.confirmLabel}
          </Button>
          <Button variant="outline" onClick={onClose} disabled={busy} block>Cancel</Button>
        </div>
      </form>
    </DialogContent>
  );
}

/** Definition-list row used on detail pages. */
export function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line/50 py-2 last:border-b-0">
      <dt className="shrink-0 text-sm text-ink-soft">{label}</dt>
      <dd className="min-w-0 break-words text-right text-sm text-ink">{children}</dd>
    </div>
  );
}
