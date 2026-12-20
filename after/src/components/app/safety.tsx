"use client";

import * as React from "react";
import { DropdownMenu } from "radix-ui";
import { Ban, Flag, HeartOff, MoreHorizontal, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Button } from "@/components/ui/button";
import { Field, FormError, Textarea } from "@/components/ui/field";
import { rpc } from "@/components/app/use-rpc";
import { REPORT_CATEGORIES, type ReportCategory } from "@/lib/constants";
import { cn, errorMessage } from "@/lib/utils";
import type { ReportTarget } from "@/lib/types";

const TARGET_NOUN: Record<ReportTarget["type"], string> = {
  profile: "profile", photo: "photo", ad: "ad", message: "message", conversation: "conversation",
};

interface ReportDialogProps {
  target: ReportTarget | null;
  onOpenChange: (open: boolean) => void;
  /** Called after a report is sent, with whether the person also chose to block. */
  onDone?: (blocked: boolean) => void;
}

export function ReportDialog({ target, onOpenChange, onDone }: ReportDialogProps) {
  if (!target) return null;
  // Keyed so the form starts empty for each new target.
  return <ReportForm key={`${target.type}:${target.id ?? target.userId}`} target={target} onOpenChange={onOpenChange} onDone={onDone} />;
}

function ReportForm({ target, onOpenChange, onDone }: ReportDialogProps & { target: ReportTarget }) {
  const [category, setCategory] = React.useState<ReportCategory | null>(null);
  const [details, setDetails] = React.useState("");
  const [alsoBlock, setAlsoBlock] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const name = target.userName ?? "this person";

  async function submit() {
    if (!category) {
      setError("Choose what best describes the problem.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await rpc("submit_report", {
        p_reported_user: target.userId,
        p_target_type: target.type,
        p_target_id: target.id,
        p_category: category,
        p_details: details,
      });
      if (alsoBlock) await rpc("block_user", { p_target: target.userId });
      toast.success(alsoBlock ? `Report sent. ${name} is blocked.` : "Report sent. Our team will review it.");
      onOpenChange(false);
      onDone?.(alsoBlock);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent
        title={`Report this ${TARGET_NOUN[target.type]}`}
        description={`${name} will not be told who reported them. A moderator reviews every report.`}
      >
        <fieldset className="space-y-2">
          <legend className="sr-only">What is the problem?</legend>
          {REPORT_CATEGORIES.map((c) => (
            <label
              key={c.value}
              className={cn(
                "flex min-h-14 cursor-pointer items-start gap-3 rounded-control border px-4 py-3 transition-colors",
                category === c.value ? "border-wine bg-blush/50" : "border-line bg-paper hover:border-ink-faint",
              )}
            >
              <input
                type="radio"
                name="report-category"
                value={c.value}
                checked={category === c.value}
                onChange={() => setCategory(c.value)}
                className="mt-1 size-4 accent-wine"
              />
              <span>
                <span className="block font-medium">{c.label}</span>
                <span className="block text-sm text-ink-soft">{c.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <Field label="What happened?" htmlFor="report-details" optional counter={`${details.length}/1000`} className="mt-4">
          <Textarea
            id="report-details"
            value={details}
            maxLength={1000}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Anything that helps a moderator understand"
          />
        </Field>
        <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} className="size-4 accent-wine" />
          <span>Also block {name}</span>
        </label>
        {category === "threats_extortion" || category === "underage" ? (
          <p className="mt-3 rounded-control bg-sand px-4 py-3 text-sm text-ink-soft">
            If you or someone else is in immediate danger, contact your local emergency services first.
          </p>
        ) : null}
        <div className="mt-4 space-y-3">
          <FormError message={error} />
          <Button block loading={busy} onClick={() => void submit()}>Send report</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface BlockDialogProps {
  target: { id: string; name: string | null } | null;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
}

export function BlockDialog({ target, onOpenChange, onDone }: BlockDialogProps) {
  const [busy, setBusy] = React.useState(false);
  if (!target) return null;
  const name = target.name ?? "this person";
  return (
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      title={`Block ${name}?`}
      description="You will stop seeing each other anywhere in AFTER. Any match and conversation between you ends. They are not told."
      confirmLabel="Block"
      destructive
      loading={busy}
      onConfirm={async () => {
        setBusy(true);
        try {
          await rpc("block_user", { p_target: target.id });
          toast.success(`${name} is blocked`);
          onOpenChange(false);
          onDone?.();
        } catch (err) {
          toast.error(errorMessage(err));
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

interface UnmatchDialogProps {
  target: { matchId: string; name: string | null } | null;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
}

export function UnmatchDialog({ target, onOpenChange, onDone }: UnmatchDialogProps) {
  const [busy, setBusy] = React.useState(false);
  if (!target) return null;
  const name = target.name ?? "this person";
  return (
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      title={`Unmatch ${name}?`}
      description="The conversation closes for both of you and you will not be shown to each other again."
      confirmLabel="Unmatch"
      destructive
      loading={busy}
      onConfirm={async () => {
        setBusy(true);
        try {
          await rpc("unmatch", { p_match: target.matchId });
          toast.success(`You unmatched ${name}`);
          onOpenChange(false);
          onDone?.();
        } catch (err) {
          toast.error(errorMessage(err));
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

interface PersonMenuProps {
  userId: string;
  name: string | null;
  matchId?: string | null;
  /** What a report from this menu is about. Defaults to the person's profile. */
  reportTarget?: Pick<ReportTarget, "type" | "id">;
  /** Offer "Hide profile" (a pass) when shown on a profile that is not a match. */
  onHide?: () => void;
  /** Called after block, unmatch, or report-with-block: the person is gone from this screen. */
  onGone?: () => void;
  className?: string;
  tone?: "plain" | "onPhoto";
}

/** The "..." menu shown wherever another person appears: report, block, unmatch, hide. */
export function PersonMenu({ userId, name, matchId, reportTarget, onHide, onGone, className, tone = "plain" }: PersonMenuProps) {
  const [report, setReport] = React.useState<ReportTarget | null>(null);
  const [block, setBlock] = React.useState(false);
  const [unmatch, setUnmatch] = React.useState(false);
  const item =
    "flex min-h-11 cursor-pointer select-none items-center gap-3 rounded-xl px-3 text-[0.95rem] outline-none data-[highlighted]:bg-sand";
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger
          aria-label={`More options for ${name ?? "this person"}`}
          className={cn(
            "grid size-11 place-items-center rounded-full",
            tone === "onPhoto" ? "bg-night/45 text-white backdrop-blur hover:bg-night/60" : "text-ink hover:bg-sand",
            className,
          )}
        >
          <MoreHorizontal className="size-5" aria-hidden />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={6}
            className="z-50 min-w-56 rounded-2xl border border-line bg-paper p-1.5 shadow-float data-[state=open]:animate-fade"
          >
            {onHide ? (
              <DropdownMenu.Item className={item} onSelect={onHide}>
                <EyeOff className="size-4" aria-hidden /> Hide this profile
              </DropdownMenu.Item>
            ) : null}
            {matchId ? (
              <DropdownMenu.Item className={item} onSelect={() => setUnmatch(true)}>
                <HeartOff className="size-4" aria-hidden /> Unmatch
              </DropdownMenu.Item>
            ) : null}
            <DropdownMenu.Item className={item} onSelect={() => setBlock(true)}>
              <Ban className="size-4" aria-hidden /> Block
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={cn(item, "text-danger")}
              onSelect={() =>
                setReport({ userId, userName: name, type: reportTarget?.type ?? "profile", id: reportTarget?.id ?? null })
              }
            >
              <Flag className="size-4" aria-hidden /> Report
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <ReportDialog target={report} onOpenChange={(o) => !o && setReport(null)} onDone={(blocked) => blocked && onGone?.()} />
      <BlockDialog target={block ? { id: userId, name } : null} onOpenChange={(o) => !o && setBlock(false)} onDone={onGone} />
      <UnmatchDialog
        target={unmatch && matchId ? { matchId, name } : null}
        onOpenChange={(o) => !o && setUnmatch(false)}
        onDone={onGone}
      />
    </>
  );
}
