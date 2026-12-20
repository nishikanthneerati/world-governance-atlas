"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormNotice, Input } from "@/components/ui/field";
import { supabaseBrowser } from "@/lib/supabase/client";
import { siteUrl } from "@/lib/env";
import { errorMessage } from "@/lib/utils";

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const { error: err } = await supabaseBrowser().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${siteUrl()}/auth/confirm?next=/reset-password`,
    });
    setBusy(false);
    if (err) return setError(errorMessage(err));
    setSent(true);
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <h1 className="text-4xl">Reset your password</h1>
      <p className="mt-2 text-ink-soft">Enter your email and we will send a link to choose a new one.</p>
      <div className="mt-7 space-y-4">
        <Field label="Email" htmlFor="email">
          <Input id="email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <FormError message={error} />
        {sent ? (
          <FormNotice>If an account exists for that address, a reset link is on its way.</FormNotice>
        ) : (
          <Button type="submit" block loading={busy}>Send reset link</Button>
        )}
      </div>
      <p className="mt-6 text-sm">
        <Link href="/login" className="text-ink-soft underline-offset-4 hover:text-ink hover:underline">Back to sign in</Link>
      </p>
    </form>
  );
}
