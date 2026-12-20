"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormNotice, Input } from "@/components/ui/field";
import { supabaseBrowser } from "@/lib/supabase/client";
import { env, isSupabaseConfigured } from "@/lib/env";
import { cn, errorMessage, safeNext } from "@/lib/utils";

type Mode = "email" | "phone";

export function LoginForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const notice = params.get("notice");
  const linkError = params.get("error");
  const [mode, setMode] = React.useState<Mode>("email");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [code, setCode] = React.useState("");
  const [codeSent, setCodeSent] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(linkError);

  const done = () => {
    // Full navigation so the server sees the new session cookie straight away.
    window.location.assign(next);
  };

  async function signInEmail(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isSupabaseConfigured) return setError("AFTER is not connected to its database yet. See the setup page.");
    setBusy(true);
    const { error: err } = await supabaseBrowser().auth.signInWithPassword({ email: email.trim(), password });
    if (err) {
      setBusy(false);
      return setError(errorMessage(err));
    }
    done();
  }

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const normalised = phone.replace(/[\s()-]/g, "");
    if (!/^\+[1-9]\d{7,14}$/.test(normalised)) {
      return setError("Enter your number with country code, for example +44 7700 900123.");
    }
    setBusy(true);
    const { error: err } = await supabaseBrowser().auth.signInWithOtp({ phone: normalised });
    setBusy(false);
    if (err) return setError(errorMessage(err));
    setPhone(normalised);
    setCodeSent(true);
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const { error: err } = await supabaseBrowser().auth.verifyOtp({ phone, token: code.trim(), type: "sms" });
    if (err) {
      setBusy(false);
      return setError(errorMessage(err, "That code did not work. Check it and try again."));
    }
    done();
  }

  return (
    <div>
      <h1 className="text-4xl">Welcome back</h1>
      <p className="mt-2 text-ink-soft">Sign in to see who is around.</p>

      {notice === "confirmed" ? <div className="mt-5"><FormNotice>Email confirmed. Sign in to continue.</FormNotice></div> : null}
      {notice === "password" ? <div className="mt-5"><FormNotice>Password updated. Sign in with your new password.</FormNotice></div> : null}
      {notice === "deleted" ? <div className="mt-5"><FormNotice>Your account and data have been deleted.</FormNotice></div> : null}

      {env.phoneAuth ? (
        <div role="tablist" aria-label="Sign-in method" className="mt-6 grid grid-cols-2 rounded-full bg-sand p-1">
          {(["email", "phone"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              type="button"
              aria-selected={mode === m}
              onClick={() => { setMode(m); setError(null); }}
              className={cn("h-10 rounded-full text-sm font-medium transition-colors", mode === m ? "bg-paper text-ink shadow-sm" : "text-ink-soft")}
            >
              {m === "email" ? "Email" : "Phone"}
            </button>
          ))}
        </div>
      ) : null}

      {mode === "email" ? (
        <form onSubmit={signInEmail} className="mt-6 space-y-4" noValidate>
          <Field label="Email" htmlFor="email">
            <Input id="email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label="Password" htmlFor="password">
            <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
          <FormError message={error} />
          <Button type="submit" block loading={busy}>Sign in</Button>
          <p className="text-center text-sm">
            <Link href="/forgot-password" className="text-ink-soft underline-offset-4 hover:text-ink hover:underline">Forgot your password?</Link>
          </p>
        </form>
      ) : !codeSent ? (
        <form onSubmit={sendCode} className="mt-6 space-y-4" noValidate>
          <Field label="Mobile number" htmlFor="phone" hint="We text you a one-time code. Your number is never shown to anyone.">
            <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+44 7700 900123" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </Field>
          <FormError message={error} />
          <Button type="submit" block loading={busy}>Text me a code</Button>
        </form>
      ) : (
        <form onSubmit={verifyCode} className="mt-6 space-y-4" noValidate>
          <Field label="Code" htmlFor="code" hint={`Sent to ${phone}.`}>
            <Input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} required />
          </Field>
          <FormError message={error} />
          <Button type="submit" block loading={busy}>Verify and sign in</Button>
          <Button variant="quiet" block onClick={() => { setCodeSent(false); setCode(""); }}>Use a different number</Button>
        </form>
      )}

      <p className="mt-6 text-sm text-ink-soft">
        New to AFTER? <Link href="/register" className="font-medium text-wine underline-offset-4 hover:underline">Create an account</Link>
      </p>
    </div>
  );
}
