import Link from "next/link";
import { Wordmark } from "@/components/app/wordmark";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5 sm:px-8">
        <Wordmark />
        <Link href="/discover" className="text-sm text-ink-soft underline-offset-4 hover:text-ink hover:underline">Open the app</Link>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-24 pt-8 sm:px-8">
        <article className="[&_h1]:text-5xl [&_h2]:mt-10 [&_h2]:text-2xl [&_li]:mt-2 [&_p]:mt-4 [&_p]:max-w-prose [&_p]:text-ink-soft [&_ul]:mt-4 [&_ul]:max-w-prose [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:text-ink-soft">
          {children}
        </article>
        <nav aria-label="Policies" className="mt-14 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-6 text-sm text-ink-soft">
          <Link href="/safety" className="hover:text-ink">Safety</Link>
          <Link href="/guidelines" className="hover:text-ink">Community guidelines</Link>
          <Link href="/privacy" className="hover:text-ink">Privacy</Link>
          <Link href="/terms" className="hover:text-ink">Terms</Link>
        </nav>
      </main>
    </div>
  );
}
