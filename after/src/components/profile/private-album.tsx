"use client";

import * as React from "react";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { rpc } from "@/components/app/use-rpc";
import { Photo } from "@/components/app/photo";
import { Button } from "@/components/ui/button";
import { SwitchRow } from "@/components/ui/switch";
import { errorMessage } from "@/lib/utils";
import type { FullProfile } from "@/lib/types";

interface PrivateAlbumProps {
  profile: FullProfile;
  /** Called after a request is sent so the page can show "Requested". */
  onRequested: () => void;
}

/** The consent-based private album: locked until the owner shares it with a match. */
export function PrivateAlbum({ profile, onRequested }: PrivateAlbumProps) {
  const [asking, setAsking] = React.useState(false);
  const name = profile.display_name?.trim() || "this person";
  const matched = Boolean(profile.match_id);
  const privatePhotos = profile.photos.filter((p) => p.is_private);
  const unlocked = profile.private_access === "owner" || profile.private_access === "granted";

  async function ask() {
    setAsking(true);
    try {
      await rpc<null>("request_private_photos", { p_owner: profile.id });
      toast.success(`${name} will be asked`);
      onRequested();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAsking(false);
    }
  }

  if (unlocked) {
    if (privatePhotos.length === 0) return null;
    return (
      <section className="px-1">
        <h3 className="flex items-center gap-2 text-2xl">
          <Lock className="size-5 text-ink-faint" strokeWidth={1.6} aria-hidden />
          Private album
        </h3>
        <p className="mt-1.5 text-sm text-ink-soft">
          {profile.is_me
            ? "Only matches you choose to share with can see these."
            : `${name} shared these with you. Please keep them between the two of you.`}
        </p>
        <ul className="-mx-1 mt-4 grid grid-cols-2 gap-3">
          {privatePhotos.map((photo, i) => (
            <li key={photo.id}>
              <Photo
                path={photo.path}
                alt={`Private photo ${i + 1} of ${profile.is_me ? "you" : name}`}
                className="aspect-[4/5] w-full rounded-2xl"
              />
            </li>
          ))}
        </ul>
      </section>
    );
  }

  if (profile.private_photo_count <= 0) return null;

  return (
    <section className="flex flex-col items-center rounded-card border border-dashed border-line bg-paper px-6 py-8 text-center">
      <div className="grid size-12 place-items-center rounded-full bg-sand text-ink-soft">
        <Lock className="size-5" strokeWidth={1.6} aria-hidden />
      </div>
      <h3 className="mt-4 text-2xl">Private album ({profile.private_photo_count})</h3>
      {profile.private_access === "requested" ? (
        <>
          <p className="mt-1.5 max-w-xs text-sm text-ink-soft">{name} decides whether to share these with you.</p>
          <Button variant="outline" disabled className="mt-5">
            Requested
          </Button>
        </>
      ) : matched ? (
        <>
          <p className="mt-1.5 max-w-xs text-sm text-ink-soft">
            {name} keeps some photos private. You can ask, and they decide.
          </p>
          <Button variant="outline" loading={asking} className="mt-5" onClick={() => void ask()}>
            Ask to see
          </Button>
        </>
      ) : (
        <p className="mt-1.5 max-w-xs text-sm text-ink-soft">Private photos can be requested after you match</p>
      )}
    </section>
  );
}

interface SharePrivateToggleProps {
  viewerId: string;
  name: string;
  initial: boolean;
}

/** Lets the signed-in person share (or stop sharing) their own private album with this match. */
export function SharePrivateToggle({ viewerId, name, initial }: SharePrivateToggleProps) {
  const [shared, setShared] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);

  async function change(next: boolean) {
    const previous = shared;
    setShared(next);
    setBusy(true);
    try {
      await rpc<null>("set_private_photo_access", { p_viewer: viewerId, p_grant: next });
      toast.success(next ? `${name} can now see your private photos` : `${name} can no longer see your private photos`);
    } catch (err) {
      setShared(previous);
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-card border border-line/70 bg-paper px-5 py-2">
      <SwitchRow
        id="share-private-photos"
        label={`Share my private photos with ${name}`}
        hint="Your choice, and you can stop sharing at any time."
        checked={shared}
        disabled={busy}
        onCheckedChange={(value) => void change(value)}
      />
    </section>
  );
}
