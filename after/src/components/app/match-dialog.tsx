"use client";

import Link from "next/link";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/app/photo";

interface MatchDialogProps {
  match: { name: string | null; photoPath: string | null; conversationId: string | null } | null;
  myPhotoPath: string | null;
  myName: string | null;
  onOpenChange: (open: boolean) => void;
}

/** Shown the moment a like becomes mutual. */
export function MatchDialog({ match, myPhotoPath, myName, onOpenChange }: MatchDialogProps) {
  if (!match) return null;
  const name = match.name ?? "them";
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent title={`You and ${name} like each other`} hideTitle variant="center" className="bg-night text-paper" showClose={false}>
        <div className="flex flex-col items-center pb-2 pt-6 text-center">
          <div className="flex items-center">
            <Avatar path={myPhotoPath} name={myName} size="xl" className="border-4 border-night" />
            <Avatar path={match.photoPath} name={match.name} size="xl" className="-ml-6 border-4 border-night" />
          </div>
          <p aria-hidden className="display mt-7 text-4xl italic text-paper">It is mutual</p>
          <p className="mt-3 max-w-[18rem] text-paper/75">
            You and {name} like each other. Say hello while it is fresh.
          </p>
          <div className="mt-8 flex w-full flex-col gap-2">
            {match.conversationId ? (
              <Button asChild block className="bg-paper text-night hover:bg-ivory">
                <Link href={`/messages/${match.conversationId}`}>Send a message</Link>
              </Button>
            ) : null}
            <Button variant="ghost" block className="text-paper hover:bg-paper/10" onClick={() => onOpenChange(false)}>
              Keep browsing
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
