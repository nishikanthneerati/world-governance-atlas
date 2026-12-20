import Image from "next/image";
import toast from "../../../public/photos/toast.jpg";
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
      <aside className="relative hidden overflow-hidden border-l border-white/15 bg-night text-white lg:block">
        <Image src={toast} alt="" fill sizes="50vw" placeholder="blur" className="object-cover" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/20" />
        <div className="relative flex h-full flex-col justify-end p-14">
          <p className="display text-5xl leading-[1.02]">
            Private dating.
            <br />
            Real chemistry.
            <br />
            <span className="neon-text">Your terms.</span>
          </p>
          <p className="mt-6 max-w-sm text-white/70">
            Choose who sees you, share what you want when you want, and meet people who are looking for the same thing.
            Free for everyone.
          </p>
        </div>
      </aside>
    </div>
  );
}
