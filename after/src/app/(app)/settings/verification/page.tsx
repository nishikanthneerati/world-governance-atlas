"use client";
/* eslint-disable @next/next/no-img-element --
   The preview is a local object URL for a file that has not been uploaded yet. */

import * as React from "react";
import Link from "next/link";
import { BadgeCheck, Camera, Clock, XCircle } from "lucide-react";
import { toast } from "sonner";
import { useMe } from "@/components/app/auth-provider";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { Button } from "@/components/ui/button";
import { ErrorState, PageSpinner } from "@/components/ui/feedback";
import { FormError } from "@/components/ui/field";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { ensureOk } from "@/components/profile-editor/data";
import { removeFile, uploadImage, validateImage } from "@/lib/media";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage, formatDate } from "@/lib/utils";

interface VerificationRow {
  id: string;
  kind: "photo" | "age";
  status: "pending" | "approved" | "rejected";
  reviewer_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

async function loadRequests(userId: string): Promise<VerificationRow[]> {
  const res = await supabaseBrowser()
    .from("verification_requests")
    .select("id, kind, status, reviewer_note, created_at, reviewed_at")
    .eq("user_id", userId)
    .eq("kind", "photo")
    .order("created_at", { ascending: false })
    .limit(10);
  ensureOk(res);
  return (res.data ?? []) as VerificationRow[];
}

function SelfieForm({ onSent, retry }: { onSent: () => Promise<void>; retry: boolean }) {
  const { user } = useMe();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [file, setFile] = React.useState<File | null>(null);
  const [preview, setPreview] = React.useState<string | null>(null);
  const [stage, setStage] = React.useState<"idle" | "uploading" | "sending">("idle");
  const [error, setError] = React.useState<string | null>(null);

  // Release the preview when it is replaced or the form goes away.
  React.useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function choose(next: File | null) {
    setError(null);
    if (!next) return;
    const problem = validateImage(next);
    if (problem) {
      setError(problem);
      return;
    }
    setFile(next);
    setPreview(URL.createObjectURL(next));
  }

  async function send() {
    if (!file) return setError("Take or choose a selfie first.");
    setError(null);
    let path: string | null = null;
    try {
      setStage("uploading");
      path = await uploadImage("verification", user.id, file);
      setStage("sending");
      await rpc("request_verification", { p_kind: "photo", p_selfie_path: path });
      toast.success("Selfie sent for review");
      await onSent();
    } catch (err) {
      if (path) await removeFile("verification", path).catch(() => undefined);
      setError(errorMessage(err));
    } finally {
      setStage("idle");
    }
  }

  const busy = stage !== "idle";

  return (
    <Section
      title={retry ? "Send a new selfie" : "Send a selfie"}
      description="Face the camera in good light, with nothing covering your face. Only moderators can see this photo. It never appears on your profile."
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const next = e.target.files?.[0] ?? null;
          e.target.value = "";
          choose(next);
        }}
      />
      {preview ? (
        <div className="mb-4 flex items-center gap-4">
          <img src={preview} alt="Your selfie, not sent yet" className="aspect-[4/5] w-28 rounded-2xl object-cover" />
          <p className="text-sm text-ink-soft">Check that your face is clear, then send it for review.</p>
        </div>
      ) : null}
      <div className="space-y-3">
        <div aria-live="polite">
          {busy ? (
            <p className="text-sm text-ink-soft">
              {stage === "uploading" ? "Uploading your selfie. Location data is removed first." : "Sending your request."}
            </p>
          ) : null}
        </div>
        <FormError message={error} />
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant={preview ? "outline" : "primary"} disabled={busy} onClick={() => inputRef.current?.click()}>
            <Camera className="size-4" aria-hidden /> {preview ? "Choose a different photo" : "Take or choose a selfie"}
          </Button>
          {preview ? <Button loading={busy} onClick={() => void send()}>Send for review</Button> : null}
        </div>
      </div>
    </Section>
  );
}

export default function VerificationPage() {
  const { user, profile, refresh } = useMe();
  const query = useQuery<VerificationRow[]>(`verification:${user.id}`, () => loadRequests(user.id));
  const latest = query.data?.[0] ?? null;
  const pending = latest?.status === "pending";
  const rejected = latest?.status === "rejected" && !profile.is_verified;

  return (
    <Page>
      <PageHeader title="Photo verification" back="/settings" backLabel="Settings" />
      <div className="space-y-5">
        <Section title="What verification means">
          <div className="space-y-3 text-ink-soft">
            <p>
              You send one selfie. A moderator on our team looks at it next to your profile photos and decides whether they show
              the same person. If they do, your profile gets a “Photo verified” badge.
            </p>
            <p className="rounded-control bg-sand/70 px-4 py-3 text-sm text-ink">
              The badge means a person compared a selfie with profile photos, nothing more. It does not prove anyone’s identity,
              name or legal age, and no ID document is checked. Keep using your own judgement, and read our{" "}
              <Link href="/safety" className="underline underline-offset-4">safety advice</Link> before meeting anyone.
            </p>
            <p className="text-sm">
              Your selfie is stored privately, is visible only to moderators, and is deleted with your account.
            </p>
          </div>
        </Section>

        {query.error && !query.data ? (
          <ErrorState title="Your verification status did not load" message={query.error} onRetry={() => void query.reload()} />
        ) : !query.data ? (
          <PageSpinner label="Loading your verification status" />
        ) : (
          <>
            <div aria-live="polite" className="space-y-5">
              {profile.is_verified ? (
                <Section>
                  <div className="flex gap-3">
                    <BadgeCheck className="mt-0.5 size-6 shrink-0 text-ok" aria-hidden />
                    <div>
                      <h2 className="text-xl">Your photos are verified</h2>
                      <p className="mt-1 text-sm text-ink-soft">
                        A moderator matched your selfie to your profile photos
                        {latest?.status === "approved" && latest.reviewed_at ? ` on ${formatDate(latest.reviewed_at)}` : ""}. The badge
                        shows on your profile.
                      </p>
                    </div>
                  </div>
                </Section>
              ) : pending && latest ? (
                <Section>
                  <div className="flex gap-3">
                    <Clock className="mt-0.5 size-6 shrink-0 text-warn" aria-hidden />
                    <div>
                      <h2 className="text-xl">Waiting for review</h2>
                      <p className="mt-1 text-sm text-ink-soft">
                        You sent a selfie on {formatDate(latest.created_at)}. A moderator will look at it and you will get a
                        notification with the result. There is nothing else you need to do.
                      </p>
                    </div>
                  </div>
                </Section>
              ) : rejected && latest ? (
                <Section>
                  <div className="flex gap-3">
                    <XCircle className="mt-0.5 size-6 shrink-0 text-danger" aria-hidden />
                    <div>
                      <h2 className="text-xl">Your last selfie was not approved</h2>
                      <p className="mt-1 text-sm text-ink-soft">
                        {latest.reviewer_note?.trim()
                          ? `The moderator's note: ${latest.reviewer_note.trim()}`
                          : "The moderator could not match it to your profile photos."}{" "}
                        You can try again with a clearer selfie, or update your profile photos first.
                      </p>
                    </div>
                  </div>
                </Section>
              ) : null}
            </div>

            {!profile.is_verified && !pending ? (
              <SelfieForm
                key={latest?.id ?? "first"}
                retry={Boolean(rejected)}
                onSent={async () => {
                  await query.reload();
                  await refresh();
                }}
              />
            ) : null}
          </>
        )}
      </div>
    </Page>
  );
}
