import Link from "next/link";
import { cn } from "@/lib/utils";

/** The AFTER wordmark: Bodoni capitals, tightly tracked, with a wine full stop. */
export function Wordmark({ className, href = "/", size = "md" }: { className?: string; href?: string | null; size?: "sm" | "md" | "lg" }) {
  const sizes = { sm: "text-xl", md: "text-2xl", lg: "text-5xl sm:text-6xl" } as const;
  const mark = (
    <span className={cn("display font-semibold tracking-[0.14em] text-ink", sizes[size], className)}>
      AFTER<span className="text-wine">.</span>
    </span>
  );
  if (!href) return mark;
  return (
    <Link href={href} aria-label="AFTER home" className="inline-flex rounded-md">
      {mark}
    </Link>
  );
}
