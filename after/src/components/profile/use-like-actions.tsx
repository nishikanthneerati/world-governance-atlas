"use client";

import * as React from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { track } from "@/lib/analytics";
import { rpc } from "@/components/app/use-rpc";
import { useMe } from "@/components/app/auth-provider";
import { MatchDialog } from "@/components/app/match-dialog";
import type { LikeResult } from "@/lib/types";
import { likeTargetId, type LikeTarget } from "@/components/profile/types";

interface LikedPerson {
  id: string;
  name: string | null;
  photoPath: string | null;
}

interface MatchState {
  name: string | null;
  photoPath: string | null;
  conversationId: string | null;
}

// The signed-in person's own primary photo, read once per account for the match dialog.
let myPhotoCache: { userId: string; promise: Promise<string | null> } | null = null;

function myPrimaryPhoto(userId: string): Promise<string | null> {
  if (myPhotoCache?.userId === userId) return myPhotoCache.promise;
  const promise: Promise<string | null> = Promise.resolve(
    supabaseBrowser()
      .from("profile_photos")
      .select("storage_path")
      .eq("user_id", userId)
      .eq("is_primary", true)
      .maybeSingle(),
  ).then(
    ({ data }) => (data as { storage_path: string } | null)?.storage_path ?? null,
    () => null,
  );
  myPhotoCache = { userId, promise };
  // A failed or empty read should be retried next time rather than remembered.
  void promise.then((path) => {
    if (!path && myPhotoCache?.promise === promise) myPhotoCache = null;
  });
  return promise;
}

/**
 * Sends likes and passes, records the analytics events, and owns the "It is mutual" dialog.
 * Render `matchDialog` once in the screen that uses this.
 */
export function useLikeActions() {
  const { user, profile } = useMe();
  const userId = user.id;
  const [match, setMatch] = React.useState<MatchState | null>(null);
  const [myPhotoPath, setMyPhotoPath] = React.useState<string | null>(null);

  const sendLike = React.useCallback(
    async (person: LikedPerson, target: LikeTarget, comment: string | null): Promise<LikeResult> => {
      const result = await rpc<LikeResult>("like_profile", {
        p_target: person.id,
        p_target_type: target.type,
        p_target_id: likeTargetId(target),
        p_comment: comment?.trim() ? comment.trim() : null,
      });
      track("like_sent", { target_type: target.type });
      if (result.matched) {
        if (!result.already) track("match_created");
        setMyPhotoPath(await myPrimaryPhoto(userId));
        setMatch({ name: person.name, photoPath: person.photoPath, conversationId: result.conversation_id ?? null });
      }
      return result;
    },
    [userId],
  );

  const sendPass = React.useCallback(async (personId: string): Promise<void> => {
    await rpc<null>("pass_profile", { p_target: personId });
  }, []);

  const matchDialog = (
    <MatchDialog
      match={match}
      myPhotoPath={myPhotoPath}
      myName={profile.display_name}
      onOpenChange={(open) => {
        if (!open) setMatch(null);
      }}
    />
  );

  return { sendLike, sendPass, matchDialog };
}
