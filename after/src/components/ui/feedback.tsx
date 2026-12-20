import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function Spinner({ className, label = "Loading" }: { className?: string; label?: string }) {
  return (
    <span role="status" className={cn("inline-flex items-center justify-center text-ink-faint", className)}>
      <Loader2 className="size-5 animate-spin" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function PageSpinner({ label }: { label?: string }) {
  return (
    <div className="grid min-h-[50dvh] place-items-center">
      <Spinner label={label} />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-control bg-sand", className)} />;
}

interface StateProps {
  icon?: React.ReactNode;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

/** Empty and error states: what happened, then what to do next. */
export function EmptyState({ icon, title, children, action, className }: StateProps) {
  return (
    <div className={cn("mx-auto flex max-w-sm flex-col items-center px-6 py-14 text-center", className)}>
      {icon ? <div className="mb-5 grid size-14 place-items-center rounded-full bg-blush/70 text-wine">{icon}</div> : null}
      <h2 className="text-2xl">{title}</h2>
      {children ? <div className="mt-2 text-ink-soft">{children}</div> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = "That did not load", message, onRetry,
}: { title?: string; message?: string | null; onRetry?: () => void }) {
  return (
    <div role="alert" className="mx-auto flex max-w-sm flex-col items-center px-6 py-14 text-center">
      <h2 className="text-2xl">{title}</h2>
      <p className="mt-2 text-ink-soft">{message || "Check your connection and try again."}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 inline-flex h-12 items-center rounded-full border border-line bg-paper px-6 font-medium hover:border-ink-faint"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}
