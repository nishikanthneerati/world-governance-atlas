import Link from "next/link";
import { Wordmark } from "@/components/app/wordmark";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <div className="flex flex-col px-6 py-7 sm:px-10">
        <Wordmark />
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</main>
        <p className="text-sm text-ink-faint">
          For adults aged 18 and over. <Link href="/safety" className="underline underline-offset-4 hover:text-ink">Safety</Link>{" "}
          and <Link href="/privacy" className="underline underline-offset-4 hover:text-ink">privacy</Link>.
        </p>
      </div>
      <aside className="relative hidden overflow-hidden bg-night text-paper lg:block">
        <div aria-hidden className="absolute -right-24 -top-24 size-[28rem] rounded-full bg-wine/40 blur-3xl" />
        <div aria-hidden className="absolute -bottom-32 -left-16 size-[24rem] rounded-full bg-wine-soft/25 blur-3xl" />
        <div className="relative flex h-full flex-col justify-end p-14">
          <p className="display text-6xl leading-[1.02]">
            Private dating.
            <br />
            Real chemistry.
            <br />
            <em>Your terms.</em>
          </p>
          <p className="mt-6 max-w-sm text-paper/70">
            Choose who sees you, share what you want when you want, and meet people who are looking for the same thing.
            Free for everyone.
          </p>
        </div>
      </aside>
    </div>
  );
}
