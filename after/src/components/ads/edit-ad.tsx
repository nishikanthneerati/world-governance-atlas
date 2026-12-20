"use client";

import Link from "next/link";
import { FileQuestion, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, PageSpinner } from "@/components/ui/feedback";
import { Page, PageHeader } from "@/components/ui/page";
import { useMe } from "@/components/app/auth-provider";
import { useQuery } from "@/components/app/use-rpc";
import { AdForm, type EditableAd } from "@/components/ads/ad-form";
import { UUID_RE } from "@/components/ads/ad-utils";
import { supabaseBrowser } from "@/lib/supabase/client";

const COLUMNS =
  "id, title, description, category, city, area, availability, min_age, max_age, intention, created_at, expires_at, is_active, moderation_status";

export function EditAd({ id }: { id: string }) {
  const { user } = useMe();
  const { data, error, loading, reload } = useQuery<{ ad: EditableAd | null }>(`ads:edit:${id}`, async () => {
    if (!UUID_RE.test(id)) return { ad: null };
    const { data: row, error: readError } = await supabaseBrowser()
      .from("personal_ads")
      .select(COLUMNS)
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (readError) throw readError;
    return { ad: (row as EditableAd | null) ?? null };
  });

  const backToMine = (
    <Button asChild variant="outline">
      <Link href="/ads?tab=mine">Back to my ads</Link>
    </Button>
  );

  return (
    <Page>
      <PageHeader title="Edit ad" back="/ads?tab=mine" backLabel="My ads" />
      {error ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : loading || !data ? (
        <PageSpinner label="Loading your ad" />
      ) : !data.ad ? (
        <EmptyState icon={<FileQuestion className="size-6" aria-hidden />} title="Ad not found" action={backToMine}>
          <p>It may have been deleted, or it is not one of yours.</p>
        </EmptyState>
      ) : data.ad.moderation_status === "removed" ? (
        <EmptyState icon={<ShieldAlert className="size-6" aria-hidden />} title="This ad cannot be edited" action={backToMine}>
          <p>
            A moderator removed it because it broke the{" "}
            <Link href="/guidelines" className="text-wine underline underline-offset-4">community guidelines</Link>.
            Removed ads stay removed. You can delete it and post a new one that follows the rules.
          </p>
        </EmptyState>
      ) : (
        <AdForm key={data.ad.id} ad={data.ad} />
      )}
    </Page>
  );
}
