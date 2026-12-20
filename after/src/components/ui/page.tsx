import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/** Standard page column inside the app shell. */
export function Page({ className, children, wide }: { className?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn("mx-auto w-full px-5 pb-10 pt-5 sm:px-8 sm:pt-8", wide ? "max-w-5xl" : "max-w-2xl", className)}>
      {children}
    </div>
  );
}

interface PageHeaderProps {
  title: string;
  lede?: React.ReactNode;
  back?: string;
  backLabel?: string;
  action?: React.ReactNode;
}

export function PageHeader({ title, lede, back, backLabel = "Back", action }: PageHeaderProps) {
  return (
    <header className="mb-6">
      {back ? (
        <Link href={back} className="-ml-2 mb-2 inline-flex h-11 items-center gap-1.5 rounded-full px-2 text-sm text-ink-soft hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden />
          {backLabel}
        </Link>
      ) : null}
      <div className="flex items-end justify-between gap-4">
        <h1 className="text-[2.1rem] sm:text-[2.6rem]">{title}</h1>
        {action ? <div className="shrink-0 pb-1">{action}</div> : null}
      </div>
      {lede ? <p className="mt-2 max-w-prose text-ink-soft">{lede}</p> : null}
    </header>
  );
}

export function Section({
  title, description, children, className,
}: { title?: string; description?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-card border border-line/70 bg-paper p-5 sm:p-6", className)}>
      {title ? <h2 className="text-xl">{title}</h2> : null}
      {description ? <p className="mt-1 text-sm text-ink-soft">{description}</p> : null}
      <div className={cn(title || description ? "mt-4" : "")}>{children}</div>
    </section>
  );
}
