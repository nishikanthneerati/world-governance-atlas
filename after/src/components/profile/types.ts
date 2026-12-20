import type { ProfilePhoto, ProfilePromptView } from "@/lib/types";

/** What a like is attached to. A like on the whole profile has no item. */
export type LikeTarget =
  | { type: "profile" }
  | { type: "photo"; photo: ProfilePhoto; index: number }
  | { type: "prompt"; prompt: ProfilePromptView };

export type ItemLikeTarget = Exclude<LikeTarget, { type: "profile" }>;

export function likeTargetId(target: LikeTarget): string | null {
  if (target.type === "photo") return target.photo.id;
  if (target.type === "prompt") return target.prompt.id;
  return null;
}
