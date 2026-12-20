"use client";

import * as React from "react";
import { Dialog as RadixDialog } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Dialog = RadixDialog.Root;
export const DialogTrigger = RadixDialog.Trigger;
export const DialogClose = RadixDialog.Close;

interface ContentProps extends React.ComponentPropsWithoutRef<typeof RadixDialog.Content> {
  title: string;
  description?: string;
  /** Hide the visible heading (still announced to screen readers). */
  hideTitle?: boolean;
  /** "sheet" slides up from the bottom on phones and is centred on larger screens. */
  variant?: "sheet" | "center" | "full";
  showClose?: boolean;
}

export function DialogContent({
  title, description, hideTitle, variant = "sheet", showClose = true, className, children, ...props
}: ContentProps) {
  return (
    <RadixDialog.Portal>
      <RadixDialog.Overlay className="fixed inset-0 z-50 bg-night/55 backdrop-blur-[2px] data-[state=open]:animate-fade" />
      <RadixDialog.Content
        className={cn(
          "fixed z-50 flex flex-col bg-ivory text-ink shadow-float focus:outline-none data-[state=open]:animate-rise",
          variant === "sheet" &&
            "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-card sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-[min(32rem,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-card",
          variant === "center" &&
            "left-1/2 top-1/2 max-h-[90dvh] w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-card",
          variant === "full" &&
            "inset-0 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:h-[min(52rem,92dvh)] sm:w-[min(34rem,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-card",
          className,
        )}
        {...props}
        {...(description ? {} : { "aria-describedby": undefined })}
      >
        <div className={cn("flex items-start justify-between gap-4 px-6 pt-6", hideTitle && "sr-only")}>
          <div className="space-y-1">
            <RadixDialog.Title className="display text-2xl">{title}</RadixDialog.Title>
            {description ? (
              <RadixDialog.Description className="text-sm text-ink-soft">{description}</RadixDialog.Description>
            ) : null}
          </div>
        </div>
        {showClose ? (
          <RadixDialog.Close
            aria-label="Close"
            className="absolute right-3 top-3 z-10 grid size-11 place-items-center rounded-full text-ink-soft hover:bg-sand hover:text-ink"
          >
            <X className="size-5" aria-hidden />
          </RadixDialog.Close>
        ) : null}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-4 safe-bottom">{children}</div>
      </RadixDialog.Content>
    </RadixDialog.Portal>
  );
}
