import Link from "next/link";
import { ArrowRight } from "lucide-react";

const POINTS = [
  "Your answers are used to show what you have in common with someone, and to suggest a conversation starter when you both picked the same answer.",
  "Only the answers you choose to show appear on your profile.",
  "Any other answer is revealed to a person only when they gave the same answer themselves.",
  "This is not a personality test, and there is no compatibility score.",
];

export function ChemistryExplainer({ userId }: { userId: string }) {
  return (
    <section aria-labelledby="chemistry-explainer-title" className="rounded-card bg-sand/60 p-5 sm:p-7">
      <h2 id="chemistry-explainer-title" className="text-xl">How your answers are used</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-[0.95rem] leading-relaxed text-ink-soft marker:text-wine">
        {POINTS.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <Link
        href={`/profile/${userId}`}
        className="mt-3 inline-flex min-h-11 items-center gap-1.5 font-medium text-wine underline-offset-4 hover:underline"
      >
        See how it looks on your profile <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}
