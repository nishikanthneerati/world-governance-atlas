"use client";

import * as React from "react";
import { Download, LogOut, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth, useMe } from "@/components/app/auth-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FormError, FormNotice, Input } from "@/components/ui/field";
import { Section } from "@/components/ui/page";
import { track } from "@/lib/analytics";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/utils";

async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") return body.error;
  } catch {
    // Not JSON: use the fallback.
  }
  return fallback;
}

function PasswordForm() {
  const [password, setPassword] = React.useState("");
  const [again, setAgain] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(false);
    if (password.length < 8) return setError("Use a password of at least 8 characters.");
    if (password !== again) return setError("The two passwords do not match.");
    setBusy(true);
    const { error: err } = await supabaseBrowser().auth.updateUser({ password });
    setBusy(false);
    if (err) return setError(errorMessage(err));
    setPassword("");
    setAgain("");
    setDone(true);
    toast.success("Password changed");
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <h3 className="text-lg">Change password</h3>
      <Field label="New password" htmlFor="new-password" hint="At least 8 characters.">
        <Input id="new-password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
      </Field>
      <Field label="Repeat new password" htmlFor="new-password-again">
        <Input id="new-password-again" type="password" autoComplete="new-password" minLength={8} value={again} onChange={(e) => setAgain(e.target.value)} required />
      </Field>
      <FormError message={error} />
      {done ? <FormNotice>Password changed. Other devices stay signed in unless you sign them out below.</FormNotice> : null}
      <Button type="submit" variant="outline" loading={busy}>Change password</Button>
    </form>
  );
}

function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const [typed, setTyped] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (typed.trim() !== "DELETE") return setError("Type DELETE in capital letters to confirm.");
    setBusy(true);
    // Recorded just before the request: once it succeeds there is no session left to record with.
    track("account_deleted");
    try {
      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ confirm: "DELETE" }),
      });
      if (!response.ok) {
        setError(await readError(response, "Your account could not be deleted right now. Try again."));
        setBusy(false);
        return;
      }
      // Drop whatever this tab still holds, then leave with a full navigation.
      await supabaseBrowser().auth.signOut({ scope: "local" }).catch(() => undefined);
      window.location.assign("/login?notice=deleted");
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        title="Delete your account?"
        description="This is permanent and happens straight away. It cannot be undone."
      >
        <form onSubmit={submit} noValidate className="space-y-4">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-soft">
            <li>Your profile, photos, private album and verification selfies are deleted.</li>
            <li>Your matches and conversations end, and the messages and media you sent are removed.</li>
            <li>Your likes, Personal Ads, preferences and settings are deleted.</li>
            <li>If you want a copy of your data, download it first.</li>
          </ul>
          <Field label="Type DELETE to confirm" htmlFor="delete-confirm">
            <Input
              id="delete-confirm"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
            />
          </Field>
          <FormError message={error} />
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button type="submit" variant="danger" block loading={busy} disabled={typed.trim() !== "DELETE"}>
              Delete my account
            </Button>
            <Button variant="outline" block disabled={busy} onClick={onClose}>Keep my account</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AccountSection() {
  const { user } = useMe();
  const { signOut } = useAuth();
  const [pending, setPending] = React.useState<"local" | "global" | "others" | "export" | null>(null);
  const [exportError, setExportError] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  async function leave(scope: "local" | "global" | "others") {
    setPending(scope);
    try {
      await signOut(scope);
      if (scope === "others") {
        toast.success("Signed out of your other devices");
        setPending(null);
      }
      // For the other scopes the page is already navigating to the sign-in screen.
    } catch (err) {
      toast.error(errorMessage(err));
      setPending(null);
    }
  }

  async function download() {
    setPending("export");
    setExportError(null);
    try {
      const response = await fetch("/api/account/export", { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error(await readError(response, "Your data could not be exported right now. Try again."));
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "after-data-export.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success("Your data export has downloaded");
    } catch (err) {
      setExportError(errorMessage(err));
    } finally {
      setPending(null);
    }
  }

  const busy = pending !== null;

  return (
    <Section title="Account and sessions">
      <dl className="space-y-1 text-sm">
        {user.email ? (
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-ink-soft">Email</dt>
            <dd className="break-all font-medium">{user.email}</dd>
          </div>
        ) : null}
        {user.phone ? (
          <div className="flex flex-wrap gap-x-2">
            <dt className="text-ink-soft">Phone</dt>
            <dd className="font-medium">{user.phone.startsWith("+") ? user.phone : `+${user.phone}`}</dd>
          </div>
        ) : null}
      </dl>
      <p className="mt-1 text-sm text-ink-soft">Used to sign in. Never shown to other people.</p>

      <div className="mt-6 border-t border-line/70 pt-6">
        <PasswordForm />
      </div>

      <div className="mt-6 border-t border-line/70 pt-6">
        <h3 className="text-lg">Sessions</h3>
        <p className="mt-1 text-sm text-ink-soft">If you have signed in somewhere you no longer use, sign those devices out.</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button variant="outline" loading={pending === "local"} disabled={busy} onClick={() => void leave("local")}>
            {pending === "local" ? null : <LogOut className="size-4" aria-hidden />} Sign out
          </Button>
          <Button variant="outline" loading={pending === "others"} disabled={busy} onClick={() => void leave("others")}>
            Sign out other devices
          </Button>
          <Button variant="outline" loading={pending === "global"} disabled={busy} onClick={() => void leave("global")}>
            Sign out of all devices
          </Button>
        </div>
      </div>

      <div className="mt-6 border-t border-line/70 pt-6">
        <h3 className="text-lg">Your data</h3>
        <p className="mt-1 text-sm text-ink-soft">
          Download everything AFTER holds about you as a JSON file: profile, settings, messages you sent and more.
        </p>
        <div className="mt-4 space-y-3">
          <FormError message={exportError} />
          <Button variant="outline" loading={pending === "export"} disabled={busy} onClick={() => void download()}>
            {pending === "export" ? null : <Download className="size-4" aria-hidden />} Download my data
          </Button>
        </div>
      </div>

      <div className="mt-6 border-t border-line/70 pt-6">
        <h3 className="text-lg">Delete account</h3>
        <p className="mt-1 text-sm text-ink-soft">
          Permanently removes your account and everything in it. If you only want a break, set your profile to Paused under Privacy instead.
        </p>
        <Button variant="dangerOutline" className="mt-4" disabled={busy} onClick={() => setDeleting(true)}>
          <Trash2 className="size-4" aria-hidden /> Delete account
        </Button>
      </div>

      {deleting ? <DeleteAccountDialog onClose={() => setDeleting(false)} /> : null}
    </Section>
  );
}
