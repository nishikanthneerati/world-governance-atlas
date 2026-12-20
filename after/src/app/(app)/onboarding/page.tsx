"use client";

import * as React from "react";
import { useMe, useAuth } from "@/components/app/auth-provider";
import { Wordmark } from "@/components/app/wordmark";
import { BasicsStep, DiscoveryStep, IntentionsStep, PrivacyStep, ProfileStep, TOTAL_STEPS } from "./steps";

const TITLES = ["The basics", "Your profile", "What you are open to", "Who you would like to meet", "Your privacy"] as const;

export default function OnboardingPage() {
  const { profile } = useMe();
  const { signOut } = useAuth();
  // Resume where the person left off. Steps are saved as they go.
  const [step, setStep] = React.useState(() => Math.min(Math.max(profile.onboarding_step, 1), TOTAL_STEPS));
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const firstRender = React.useRef(true);

  React.useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    headingRef.current?.focus();
  }, [step]);

  const go = (next: number) => setStep(Math.min(Math.max(next, 1), TOTAL_STEPS));
  const nav = { onBack: step > 1 ? () => go(step - 1) : undefined, onDone: () => go(step + 1), goTo: go };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-5 pb-10 pt-5 safe-top sm:px-8 sm:pt-8">
      <header className="flex items-center justify-between">
        <Wordmark href={null} size="sm" />
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex h-11 items-center rounded-full px-3 text-sm text-ink-soft underline-offset-4 hover:text-ink hover:underline"
        >
          Sign out
        </button>
      </header>

      <div className="mt-6">
        <p className="text-sm font-medium text-ink-soft" aria-live="polite">
          Step {step} of {TOTAL_STEPS}
        </p>
        <div
          role="progressbar"
          aria-label="Profile setup progress"
          aria-valuemin={1}
          aria-valuemax={TOTAL_STEPS}
          aria-valuenow={step}
          aria-valuetext={`Step ${step} of ${TOTAL_STEPS}: ${TITLES[step - 1]}`}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-sand"
        >
          <div className="h-full rounded-full bg-wine transition-[width] duration-300" style={{ width: `${(step / TOTAL_STEPS) * 100}%` }} />
        </div>
        <h1 ref={headingRef} tabIndex={-1} className="mt-6 text-4xl focus:outline-none">
          {TITLES[step - 1]}
        </h1>
      </div>

      <main id="main" className="mt-2 flex-1">
        {step === 1 ? <BasicsStep {...nav} /> : null}
        {step === 2 ? <ProfileStep {...nav} /> : null}
        {step === 3 ? <IntentionsStep {...nav} /> : null}
        {step === 4 ? <DiscoveryStep {...nav} /> : null}
        {step === 5 ? <PrivacyStep {...nav} /> : null}
      </main>

      <p className="mt-10 text-center text-xs text-ink-faint">
        Your answers are saved as you go. You can leave and pick up where you stopped.
      </p>
    </div>
  );
}
