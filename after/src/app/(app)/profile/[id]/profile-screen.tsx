"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Heart, MessageCircle, Pencil, UserRoundX } from "lucide-react";
import { toast } from "sonner";
import { useUnread } from "@/components/app/app-shell";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { PersonMenu } from "@/components/app/safety";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/ui/feedback";
import { Page } from "@/components/ui/page";
import { ActionBar, LikeButton, PassButton } from "@/components/profile/action-bar";
import { PrivateAlbum, SharePrivateToggle } from "@/components/profile/private-album";
import { ProfileSkeleton } from "@/components/profile/profile-skeleton";
import { ProfileView } from "@/components/profile/profile-view";
import { useLikeActions } from "@/components/profile/use-like-actions";
import type { LikeTarget } from "@/components/profile/types";
import { errorMessage } from "@/lib/utils";
import type { FullProfile } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ProfileScreen({ id }: { id: string }) {
  const router = useRouter();
  const { refresh: refreshUnread } = useUnread();
  const { sendLike, sendPass, matchDialog } = useLikeActions();
  const [busy, setBusy] = React.useState(false);
  const query = useQuery<FullProfile | null>(`profile:${id}`, () =>
    UUID.test(id) ? rpc<FullProfile | null>("get_profile", { p_user: id }) : Promise.resolve(null),
  );
  const profile = query.data;

  function goBack() {
    if (window.history.length > 1) router.back();
    else router.push("/discover");
  }

  const backButton = (
    <button
      type="button"
      onClick={goBack}
      className="-ml-2 mb-3 inline-flex h-11 items-center gap-1.5 rounded-full px-2 text-sm text-ink-soft hover:text-ink"
    >
      <ArrowLeft className="size-4" aria-hidden />
      Back
    </button>
  );

  if (!profile) {
    return (
      <Page className="max-w-xl">
        {backButton}
        {query.loading ? (
          <ProfileSkeleton />
        ) : query.error ? (
          <ErrorState message={query.error} onRetry={() => void query.reload()} />
        ) : (
          <EmptyState
            icon={<UserRoundX className="size-6" aria-hidden />}
            title="This profile is not available"
            action={
              <Button asChild>
                <Link href="/discover">Back to Discover</Link>
              </Button>
            }
          >
            They may have paused or removed their profile, or it is not visible to you.
          </EmptyState>
        )}
      </Page>
    );
  }

  const person = profile;
  const name = person.display_name?.trim() || "this person";
  const matched = Boolean(person.match_id);
  const canLike = !person.is_me && !matched && !person.i_liked;

  async function like(target: LikeTarget, comment: string | null) {
    const result = await sendLike(
      { id: person.id, name: person.display_name, photoPath: person.photos.find((p) => !p.is_private)?.path ?? null },
      target,
      comment,
    );
    query.setData((prev) =>
      prev
        ? {
            ...prev,
            i_liked: true,
            match_id: result.matched ? (result.match_id ?? prev.match_id) : prev.match_id,
            conversation_id: result.matched ? (result.conversation_id ?? prev.conversation_id) : prev.conversation_id,
          }
        : prev,
    );
    if (!result.matched) toast.success(`Like sent to ${name}`);
    refreshUnread();
  }

  async function likeProfile() {
    setBusy(true);
    try {
      await like({ type: "profile" }, null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function pass() {
    setBusy(true);
    try {
      await sendPass(person.id);
      refreshUnread();
      router.push("/discover");
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  }

  const gone = () => {
    refreshUnread();
    router.push("/discover");
  };

  return (
    <Page className="max-w-xl">
      {backButton}

      {person.is_me ? (
        <div className="mb-5 flex items-center justify-between gap-4 rounded-control border border-line bg-sand/70 py-2 pl-4 pr-2">
          <p className="text-sm text-ink-soft">This is how others see you</p>
          <Button asChild variant="outline" size="sm" className="h-11 gap-2">
            <Link href="/me/edit">
              <Pencil className="size-4" aria-hidden />
              Edit
            </Link>
          </Button>
        </div>
      ) : null}

      <ProfileView
        profile={person}
        headingLevel="h1"
        className={person.is_me ? "animate-rise" : "animate-rise pb-28"}
        menu={
          person.is_me ? undefined : (
            <PersonMenu
              tone="onPhoto"
              userId={person.id}
              name={person.display_name}
              matchId={person.match_id}
              onHide={canLike ? () => void pass() : undefined}
              onGone={gone}
            />
          )
        }
        onLikeItem={canLike ? like : undefined}
        onGone={gone}
      >
        <PrivateAlbum
          profile={person}
          onRequested={() => query.setData((prev) => (prev ? { ...prev, private_access: "requested" } : prev))}
        />
        {matched && !person.is_me ? (
          <SharePrivateToggle viewerId={person.id} name={name} initial={person.i_shared_private} />
        ) : null}
      </ProfileView>

      {person.is_me ? null : matched ? (
        <ActionBar>
          {person.conversation_id ? (
            <Button asChild size="lg" className="gap-2.5 shadow-float">
              <Link href={`/messages/${person.conversation_id}`}>
                <MessageCircle className="size-5" aria-hidden />
                Message
              </Link>
            </Button>
          ) : (
            <Button size="lg" disabled className="gap-2.5">
              <Heart className="size-5 fill-current" aria-hidden />
              Matched
            </Button>
          )}
        </ActionBar>
      ) : person.i_liked ? (
        <ActionBar>
          <Button size="lg" variant="outline" disabled className="gap-2.5 disabled:opacity-100">
            <Heart className="size-5 fill-wine text-wine" aria-hidden />
            Liked
          </Button>
        </ActionBar>
      ) : (
        <ActionBar
          hint={
            person.they_liked_me ? (
              <>
                <Heart className="size-3.5 fill-current" aria-hidden />
                They like you
              </>
            ) : undefined
          }
        >
          <PassButton label={`Pass on ${name}`} disabled={busy} onClick={() => void pass()} />
          <LikeButton
            label={person.they_liked_me ? `Like ${name} back and match` : `Like ${name}`}
            disabled={busy}
            onClick={() => void likeProfile()}
          />
        </ActionBar>
      )}

      {matchDialog}
    </Page>
  );
}
