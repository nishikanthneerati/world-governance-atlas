"use client";

import * as React from "react";
import { toast } from "sonner";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { Section } from "@/components/ui/page";
import { BlockedContacts } from "@/components/profile-editor/privacy-controls";
import { errorMessage, formatDate } from "@/lib/utils";

interface BlockedPerson {
  id: string;
  display_name: string | null;
  blocked_at: string;
}

export function BlockedSection() {
  const query = useQuery<BlockedPerson[]>("my-blocks", () => rpc<BlockedPerson[]>("my_blocks"));
  const [busyId, setBusyId] = React.useState<string | null>(null);

  async function unblock(person: BlockedPerson) {
    setBusyId(person.id);
    try {
      await rpc("unblock_user", { p_target: person.id });
      query.setData((prev) => (prev ?? []).filter((p) => p.id !== person.id));
      toast.success(`${person.display_name ?? "That person"} is unblocked`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <Section
        title="Blocked people"
        description="People you block cannot see you, and you do not see them. They are not told. Unblocking does not restore a match."
      >
        {query.error && !query.data ? (
          <p role="alert" className="text-sm text-danger">
            Your blocked list did not load.{" "}
            <button type="button" className="underline underline-offset-4" onClick={() => void query.reload()}>Try again</button>
          </p>
        ) : !query.data ? (
          <div className="space-y-2" role="status" aria-label="Loading blocked people">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : query.data.length === 0 ? (
          <p className="text-sm text-ink-soft">
            You have not blocked anyone. You can block someone from the menu on their profile or in a conversation.
          </p>
        ) : (
          <ul className="divide-y divide-line/70">
            {query.data.map((person) => (
              <li key={person.id} className="flex min-h-14 items-center justify-between gap-3 py-1.5">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{person.display_name ?? "Someone who left AFTER"}</span>
                  <span className="block text-sm text-ink-soft">Blocked {formatDate(person.blocked_at)}</span>
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-11 shrink-0"
                  loading={busyId === person.id}
                  onClick={() => void unblock(person)}
                >
                  Unblock<span className="sr-only"> {person.display_name ?? "this person"}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Blocked contacts"
        description="Block an email address or phone number so that person never sees you, even if they join later. Only a scrambled fingerprint is stored."
      >
        <BlockedContacts idPrefix="settings-blocked-contact" />
      </Section>
    </>
  );
}
