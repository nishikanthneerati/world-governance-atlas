import Image from "next/image";
import Link from "next/link";
import nightBar from "../../public/photos/night-bar.jpg";
import sampleProfile from "../../public/photos/sample-profile.jpg";
import glasses from "../../public/photos/glasses.jpg";
import { Heart, EyeOff, ImageIcon, PhoneOff, ShieldCheck } from "lucide-react";
import { Wordmark } from "@/components/app/wordmark";
import { Button } from "@/components/ui/button";

const controls = [
  {
    icon: EyeOff,
    title: "Incognito when you want it",
    body: "Stay out of Discover and appear only to the people you like. Or pause your profile entirely and keep your matches.",
  },
  {
    icon: ImageIcon,
    title: "Private photos, shared by you",
    body: "Keep some photos in a private album. A match can ask to see them. Nothing is shared until you say yes, and you can take it back.",
  },
  {
    icon: PhoneOff,
    title: "Block people you already know",
    body: "Add an email or phone number and that person will never be shown your profile. We keep a scrambled fingerprint, not the contact itself.",
  },
  {
    icon: ShieldCheck,
    title: "Moderated by people",
    body: "Report or block from any profile, ad or conversation. Every report is read by a moderator.",
  },
];

const steps = [
  { title: "Write a profile that sounds like you", body: "Photos, three prompts, and what you are actually open to — casual, companionship, long-term, or still deciding." },
  { title: "Like a photo or answer a prompt", body: "Start with something specific instead of a swipe. Add a comment if you have one." },
  { title: "Or post a personal ad", body: "Say what you feel like doing this week. People who are interested tell you so." },
  { title: "Talk when it is mutual", body: "Messages open only when both of you have said yes." },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Wordmark />
        <nav className="flex items-center gap-1">
          <Button asChild variant="ghost" size="sm"><Link href="/login">Sign in</Link></Button>
          <Button asChild size="sm"><Link href="/register">Join free</Link></Button>
        </nav>
      </header>

      <main>
        {/* Hero: the evening the app is named for. */}
        <section className="mx-auto max-w-6xl px-3 sm:px-8">
          <div className="relative overflow-hidden rounded-[1.75rem] bg-night text-white ring-1 ring-white/10">
            <Image src={nightBar} alt="" fill priority sizes="(min-width: 1152px) 1152px, 100vw" placeholder="blur" className="object-cover object-[70%_center]" />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-black via-black/75 to-black/10" />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
            <div className="relative grid items-end gap-12 px-6 pb-10 pt-24 sm:px-12 sm:pb-14 sm:pt-32 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="animate-rise">
                <h1 className="text-5xl leading-[1.05] sm:text-6xl lg:text-7xl">
                  Private dating.
                  <br />
                  Real chemistry.
                  <br />
                  <span className="neon-text">Your terms.</span>
                </h1>
                <p className="mt-6 max-w-md text-lg text-white/75">
                  For adults who know what they are open to and would rather be discreet about it. Free for everyone.
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Button asChild size="lg"><Link href="/register">Create your profile</Link></Button>
                  <Link href="/login" className="inline-flex h-12 items-center justify-center px-4 text-white/80 hover:text-white">I already have an account</Link>
                </div>
                <p className="mt-5 text-sm text-white/55">18 and over only</p>
              </div>

              {/* What a profile looks like. A stock photograph, labelled as a sample, not a member. */}
              <div aria-hidden className="hidden justify-self-end lg:block">
                <div className="relative w-72 overflow-hidden rounded-card ring-1 ring-white/15">
                  <Image src={sampleProfile} alt="" placeholder="blur" sizes="288px" className="aspect-[4/5] w-full object-cover" />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/60 to-transparent p-5 pt-16">
                    <p className="text-xs text-white/60">Sample profile</p>
                    <p className="display mt-1 text-2xl">A perfect evening looks like</p>
                    <p className="mt-1 text-white/70">Yours to answer</p>
                  </div>
                  <span className="neon-glow absolute right-4 top-4 grid size-11 place-items-center rounded-full bg-wine text-black">
                    <Heart className="size-5" strokeWidth={1.75} />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <h2 className="max-w-xl text-4xl sm:text-5xl">You decide who sees you</h2>
          <p className="mt-4 max-w-xl text-lg text-ink-soft">
            Privacy here is a set of switches you control, not a paragraph in the small print.
          </p>
          <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2">
            {controls.map(({ icon: Icon, title, body }) => (
              <div key={title} className="flex gap-5">
                <div className="grid size-12 shrink-0 place-items-center rounded-full bg-blush text-wine">
                  <Icon className="size-5" strokeWidth={1.6} aria-hidden />
                </div>
                <div>
                  <h3 className="text-2xl">{title}</h3>
                  <p className="mt-2 text-ink-soft">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="border-y border-line/70 bg-paper">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <h2 className="text-4xl sm:text-5xl">How it goes</h2>
              <p className="mt-4 max-w-sm text-lg text-ink-soft">From sign-up to a first conversation, in the order it happens.</p>
            </div>
            <ol className="space-y-8">
              {steps.map((s, i) => (
                <li key={s.title} className="grid grid-cols-[3rem_1fr] gap-4 border-b border-line/70 pb-8 last:border-0 last:pb-0">
                  <span className="display text-4xl text-wine">{i + 1}</span>
                  <div>
                    <h3 className="text-2xl">{s.title}</h3>
                    <p className="mt-2 text-ink-soft">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <div className="grid gap-10 lg:grid-cols-2">
            <div>
              <h2 className="text-4xl sm:text-5xl">Free means all of it</h2>
              <p className="mt-4 max-w-md text-lg text-ink-soft">
                No subscriptions, no paid likes, no boosts, no adverts. Seeing who likes you, messaging your matches and
                posting personal ads cost nothing, and everyone has the same access.
              </p>
            </div>
            <div className="rounded-card bg-blush/60 p-8">
              <h3 className="text-3xl">Before you meet</h3>
              <p className="mt-3 text-ink-soft">
                Meet in a public place, tell a friend where you are going, and arrange your own way home.
                We cannot verify everything about anyone, so trust your judgement.
              </p>
              <Link href="/safety" className="mt-5 inline-block font-medium text-wine underline underline-offset-4">Read the safety guide</Link>
            </div>
          </div>
          <div className="relative mt-16 overflow-hidden rounded-card ring-1 ring-white/10">
            <Image src={glasses} alt="" placeholder="blur" sizes="(min-width: 1152px) 1152px, 100vw" className="h-72 w-full object-cover sm:h-96" />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10">
              <p className="display text-3xl sm:text-5xl">See who is around <span className="neon-text">after.</span></p>
              <Button asChild size="lg" className="mt-5"><Link href="/register">Join free</Link></Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 text-sm text-ink-soft sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <Wordmark size="sm" />
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/safety" className="hover:text-ink">Safety</Link>
            <Link href="/guidelines" className="hover:text-ink">Community guidelines</Link>
            <Link href="/privacy" className="hover:text-ink">Privacy</Link>
            <Link href="/terms" className="hover:text-ink">Terms</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
