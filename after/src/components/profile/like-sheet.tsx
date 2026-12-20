"use client";

import * as React from "react";
import { Flag } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { Photo } from "@/components/app/photo";
import { errorMessage } from "@/lib/utils";
import type { ItemLikeTarget } from "@/components/profile/types";

const MAX_COMMENT = 300;

interface LikeSheetProps {
  /** The person's name as shown in headings ("Maya"). */
  name: string;
  target: ItemLikeTarget | null;
  onOpenChange: (open: boolean) => void;
  /** Resolves when the like is saved. Rejections are shown as a toast and the sheet stays open. */
  onSend: (target: ItemLikeTarget, comment: string | null) => Promise<void>;
  /** When given, a photo can be reported from this sheet. */
  onReportPhoto?: (photoId: string) => void;
}

/** The small sheet behind every photo and prompt heart: what you are liking, and an optional note. */
export function LikeSheet({ target, ...rest }: LikeSheetProps) {
  if (!target) return null;
  const key = target.type === "photo" ? `photo:${target.photo.id}` : `prompt:${target.prompt.id}`;
  // Keyed so the comment starts empty for each new target.
  return <LikeForm key={key} target={target} {...rest} />;
}

function LikeForm({ name, target, onOpenChange, onSend, onReportPhoto }: LikeSheetProps & { target: ItemLikeTarget }) {
  const [comment, setComment] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function send() {
    setBusy(true);
    try {
      await onSend(target, comment.trim() ? comment.trim() : null);
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (busy ? undefined : onOpenChange(open))}>
      <DialogContent
        title={target.type === "photo" ? `Like ${name}’s photo` : `Like ${name}’s answer`}
        description={`${name} will see what you liked and anything you add.`}
      >
        {target.type === "photo" ? (
          <Photo
            path={target.photo.path}
            alt={`Photo ${target.index + 1} of ${name}`}
            className="mx-auto aspect-[4/5] w-36 rounded-2xl"
          />
        ) : (
          <figure className="rounded-2xl border border-line/70 bg-paper px-5 py-4">
            <figcaption className="text-sm text-ink-soft">{target.prompt.prompt}</figcaption>
            <blockquote className="display mt-1.5 line-clamp-4 text-xl leading-snug">{target.prompt.answer}</blockquote>
          </figure>
        )}

        <Field
          label="Add a comment"
          htmlFor="like-comment"
          optional
          counter={`${comment.length}/${MAX_COMMENT}`}
          className="mt-5"
        >
          <Textarea
            id="like-comment"
            value={comment}
            maxLength={MAX_COMMENT}
            onChange={(e) => setComment(e.target.value)}
            placeholder={target.type === "photo" ? "Say what caught your eye" : "Reply to what they wrote"}
            className="min-h-24"
          />
        </Field>

        <Button block loading={busy} className="mt-4" onClick={() => void send()}>
          Send like
        </Button>

        {target.type === "photo" && onReportPhoto ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onReportPhoto(target.photo.id)}
            className="mx-auto mt-2 flex min-h-11 items-center gap-2 rounded-full px-4 text-sm text-ink-soft hover:text-danger disabled:opacity-50"
          >
            <Flag className="size-4" aria-hidden />
            Report this photo
          </button>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
