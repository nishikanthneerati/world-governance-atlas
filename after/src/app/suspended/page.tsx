"use client";

import * as React from "react";
import Link from "next/link";
import { Wordmark } from "@/components/app/wordmark";
import { Button } from "@/components/ui/button";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function SuspendedPage() {
  const [status, setStatus] = React.useState<string | null>(null);

  React.useEffect(() => {
    const supabase = supabaseBrowser();
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return window.location.assign("/login");
      const { data: p } = await supabase.from("profiles").select("status").eq("id", data.user.id).maybeSingle();
      const s = (p as { status?: string } | null)?.status ?? null;
      if (s && s !== "suspended" && s !== "banned") return window.location.assign("/discover");
      setStatus(s);
    });
  }, []);

  async function signOut() {
    await supabaseBrowser().auth.signOut();
    window.location.assign("/login");
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-10">
      <Wordmark />
      <main className="flex flex-1 flex-col justify-center">
        <h1 className="text-4xl">{status === "banned" ? "This account has been closed" : "This account is suspended"}</h1>
        <p className="mt-4 text-ink-soft">
          {status === "banned"
            ? "A moderator closed this account for breaking the community guidelines."
            : "A moderator has paused this account while a report is reviewed. Your profile is hidden and you cannot send likes or messages for now."}
        </p>
        <p className="mt-3 text-ink-soft">
          If you think this is a mistake, contact support from the email address on your account and a different
          moderator will review it.
        </p>
        <div className="mt-8 flex flex-col gap-2">
          <Button asChild variant="outline" block><Link href="/guidelines">Read the community guidelines</Link></Button>
          <Button variant="quiet" block onClick={() => void signOut()}>Sign out</Button>
        </div>
      </main>
    </div>
  );
}
