"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/field";
import { PageSpinner } from "@/components/ui/feedback";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/utils";

export default function ResetPasswordPage() {
  const [ready, setReady] = React.useState<"checking" | "ok" | "expired">("checking");
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    void supabaseBrowser().auth.getUser().then(({ data }) => setReady(data.user ? "ok" : "expired"));
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Use a password of at least 8 characters.");
    setBusy(true);
    const { error: err } = await supabaseBrowser().auth.updateUser({ password });
    if (err) {
      setBusy(false);
      return setError(errorMessage(err));
    }
    // Sign out everywhere so the new password is required on every device.
    await supabaseBrowser().auth.signOut({ scope: "global" });
    window.location.assign("/login?notice=password");
  }

  if (ready === "checking") return <PageSpinner />;
  if (ready === "expired") {
    return (
      <div>
        <h1 className="text-4xl">This link has expired</h1>
        <p className="mt-2 text-ink-soft">Reset links work once and for a short time. Request a new one.</p>
        <Button asChild block className="mt-6"><Link href="/forgot-password">Send a new link</Link></Button>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} noValidate>
      <h1 className="text-4xl">Choose a new password</h1>
      <div className="mt-7 space-y-4">
        <Field label="New password" htmlFor="password" hint="At least 8 characters. You will be signed out on all devices.">
          <Input id="password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <FormError message={error} />
        <Button type="submit" block loading={busy}>Save new password</Button>
      </div>
    </form>
  );
}
