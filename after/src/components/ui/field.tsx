import * as React from "react";
import { cn } from "@/lib/utils";

const control =
  "w-full rounded-control border border-line bg-paper px-4 text-ink placeholder:text-ink-faint transition-colors focus:border-wine focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-wine/20 disabled:opacity-60 aria-[invalid=true]:border-danger";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return <input ref={ref} className={cn(control, "h-12", className)} {...props} />;
  },
);

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return <textarea ref={ref} className={cn(control, "min-h-28 resize-y py-3 leading-relaxed", className)} {...props} />;
  },
);

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...props }, ref) {
    return (
      <select
        ref={ref}
        className={cn(
          control,
          "h-12 appearance-none bg-[length:1rem] bg-[right_1rem_center] bg-no-repeat pr-10",
          "bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%235c5451%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')]",
          className,
        )}
        {...props}
      >
        {children}
      </select>
    );
  },
);

interface FieldProps {
  label: string;
  htmlFor?: string;
  hint?: React.ReactNode;
  error?: string | null;
  optional?: boolean;
  counter?: string;
  className?: string;
  children: React.ReactNode;
}

/** Label + control + hint/error, wired for screen readers by the caller's `id`/`aria-describedby`. */
export function Field({ label, htmlFor, hint, error, optional, counter, className, children }: FieldProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
          {label}
          {optional ? <span className="ml-1.5 font-normal text-ink-faint">optional</span> : null}
        </label>
        {counter ? <span className="text-xs tabular-nums text-ink-faint">{counter}</span> : null}
      </div>
      {children}
      {error ? (
        <p role="alert" className="text-sm text-danger">{error}</p>
      ) : hint ? (
        <p className="text-sm text-ink-soft">{hint}</p>
      ) : null}
    </div>
  );
}

export function FormError({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-control border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
      {message}
    </p>
  );
}

export function FormNotice({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="rounded-control border border-ok/30 bg-ok/5 px-4 py-3 text-sm text-ok">
      {children}
    </p>
  );
}
