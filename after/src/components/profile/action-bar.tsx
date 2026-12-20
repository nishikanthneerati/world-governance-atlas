import * as React from "react";
import { Heart, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The floating row of profile actions. On phones it sits just above the bottom navigation
 * (4rem plus the safe area); on large screens it sits at the bottom of the content column.
 */
export function ActionBar({ children, hint }: { children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 z-20 lg:bottom-0 lg:left-64",
        "bottom-[calc(4rem+max(env(safe-area-inset-bottom),0.5rem))]",
      )}
    >
      <div className="bg-gradient-to-t from-ivory via-ivory/85 to-transparent pb-4 pt-10 lg:pb-6">
        {hint ? (
          <p className="pointer-events-auto mx-auto mb-3 flex w-fit items-center gap-1.5 rounded-full border border-wine/25 bg-blush px-4 py-1.5 text-sm text-wine-deep">
            {hint}
          </p>
        ) : null}
        <div className="mx-auto flex max-w-xl items-center justify-center gap-7 px-5 [&>*]:pointer-events-auto">
          {children}
        </div>
      </div>
    </div>
  );
}

type RoundProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label"> & { label: string };

export function PassButton({ label, className, ...props }: RoundProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        "grid size-16 place-items-center rounded-full border border-line bg-paper text-ink shadow-float",
        "transition-[transform,border-color] duration-150 hover:border-ink-faint active:scale-95 disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <X className="size-7" strokeWidth={1.6} aria-hidden />
    </button>
  );
}

export function LikeButton({ label, className, ...props }: RoundProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        "grid size-[4.5rem] place-items-center rounded-full bg-wine text-paper shadow-float",
        "transition-[transform,background-color] duration-150 hover:bg-wine-deep active:scale-95 disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <Heart className="size-8" strokeWidth={1.6} aria-hidden />
    </button>
  );
}
