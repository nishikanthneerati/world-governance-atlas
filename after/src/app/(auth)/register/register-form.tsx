"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/field";
import { supabaseBrowser } from "@/lib/supabase/client";
import { isSupabaseConfigured, siteUrl } from "@/lib/env";
import { track, trackOnce } from "@/lib/analytics";
import { errorMessage } from "@/lib/utils";

export function RegisterForm() {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [adult, setAdult] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const [resent, setResent] = React.useState(false);

  React.useEffect(() => {
    trackOnce("registration_started", { method: "email" });
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isSupabaseConfigured) {
      setError("AFTER is not connected to its database yet. See the setup page.");
      return;
    }
    if (!name.trim()) return setError("Enter the name you want people to see.");
    if (password.length < 8) return setError("Use a password of at least 8 characters.");
    if (!adult) return setError("You need to confirm you are 18 or over to use AFTER.");
    setBusy(true);
    const { data, error: err } = await supabaseBrowser().auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: name.trim(), age_confirmed: true },
        emailRedirectTo: `${siteUrl()}/auth/confirm?next=/onboarding`,
      },
    });
    setBusy(false);
    if (err) return setError(errorMessage(err));
    track("registration_completed", { method: "email" });
    if (data.session) {
      router.replace("/onboarding");
      return;
    }
    setSentTo(email.trim());
  }

  async function resend() {
    if (!sentTo) return;
    const { error: err } = await supabaseBrowser().auth.resend({
      type: "signup",
      email: sentTo,
      options: { emailRedirectTo: `${siteUrl()}/auth/confirm?next=/onboarding` },
    });
    if (err) setError(errorMessage(err));
    else setResent(true);
  }

  if (sentTo) {
    return (
      <div>
        <div className="mb-5 grid size-14 place-items-center rounded-full bg-blush text-wine">
          <MailCheck className="size-6" aria-hidden />
        </div>
        <h1 className="text-4xl">Check your email</h1>
        <p className="mt-3 text-ink-soft">
          We sent a confirmation link to <strong className="font-medium text-ink">{sentTo}</strong>. Open it on this device
          to finish creating your account.
        </p>
        <div className="mt-6 space-y-3">
          <FormError message={error} />
          {resent ? <p role="status" className="text-sm text-ok">Sent again. It can take a minute to arrive.</p> : null}
          <Button variant="outline" block onClick={() => void resend()}>Send the link again</Button>
          <Button variant="quiet" block onClick={() => setSentTo(null)}>Use a different email</Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <h1 className="text-4xl">Create your account</h1>
      <p className="mt-2 text-ink-soft">Free, and it stays free. No subscriptions, no paid likes.</p>
      <div className="mt-7 space-y-4">
        <Field label="Name" htmlFor="name" hint="A first name or a name you choose. You can change it later.">
          <Input id="name" autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <Field label="Email" htmlFor="email" hint="Never shown to other people.">
          <Input id="email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label="Password" htmlFor="password" hint="At least 8 characters.">
          <Input id="password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <label className="flex cursor-pointer items-start gap-3 rounded-control border border-line bg-paper px-4 py-3.5">
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="mt-1 size-4 accent-wine" />
          <span className="text-sm">
            I confirm I am 18 or over, and I agree to the{" "}
            <Link href="/terms" className="underline underline-offset-4">terms</Link>,{" "}
            <Link href="/privacy" className="underline underline-offset-4">privacy notice</Link> and{" "}
            <Link href="/guidelines" className="underline underline-offset-4">community guidelines</Link>.
          </span>
        </label>
        <FormError message={error} />
        <Button type="submit" block loading={busy}>Create account</Button>
      </div>
      <p className="mt-6 text-sm text-ink-soft">
        Already have an account? <Link href="/login" className="font-medium text-wine underline-offset-4 hover:underline">Sign in</Link>
      </p>
    </form>
  );
}
