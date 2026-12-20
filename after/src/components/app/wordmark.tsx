import Link from "next/link";
import { cn } from "@/lib/utils";

/** The AFTER wordmark: bold system capitals, widely tracked, with a full stop. */
export function Wordmark({ className, href = "/", size = "md" }: { className?: string; href?: string | null; size?: "sm" | "md" | "lg" }) {
  const sizes = { sm: "text-base", md: "text-lg", lg: "text-4xl sm:text-5xl" } as const;
  const mark = (
    <span className={cn("display font-semibold tracking-[0.14em] text-ink", sizes[size], className)}>
      AFTER<span className="neon-text">.</span>
    </span>
  );
  if (!href) return mark;
  return (
    <Link href={href} aria-label="AFTER home" className="inline-flex rounded-md">
      {mark}
    </Link>
  );
}
