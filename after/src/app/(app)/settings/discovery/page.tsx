"use client";

import * as React from "react";
import { toast } from "sonner";
import { useMe } from "@/components/app/auth-provider";
import { useQuery } from "@/components/app/use-rpc";
import { Button } from "@/components/ui/button";
import { ErrorState, PageSpinner } from "@/components/ui/feedback";
import { FormError, FormNotice } from "@/components/ui/field";
import { Page, PageHeader, Section } from "@/components/ui/page";
import {
  DEFAULT_PREFS, loadInterestCatalog, loadPreferences, savePreferences, validatePrefs, type PrefsDraft,
} from "@/components/profile-editor/data";
import { PreferencesFields } from "@/components/profile-editor/fields";
import { errorMessage } from "@/lib/utils";
import type { Interest } from "@/lib/types";

interface DiscoveryData {
  prefs: PrefsDraft;
  interests: Interest[];
}

function DiscoveryForm({ data }: { data: DiscoveryData }) {
  const { user, profile } = useMe();
  const [draft, setDraft] = React.useState<PrefsDraft>(data.prefs);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const problem = validatePrefs(draft);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await savePreferences(user.id, draft);
      setSaved(true);
      toast.success("Discovery preferences saved");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Section>
        <PreferencesFields
          idPrefix="discovery"
          value={draft}
          onChange={(v) => {
            setDraft(v);
            setSaved(false);
          }}
          hasLocation={profile.lat !== null && profile.lng !== null}
          extended={{ interests: data.interests }}
        />
      </Section>
      <div className="mt-5 space-y-3">
        <FormError message={error} />
        {saved ? <FormNotice>Saved. Discover will use these the next time it loads.</FormNotice> : null}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="submit" loading={busy}>Save preferences</Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setDraft(DEFAULT_PREFS);
              setSaved(false);
            }}
          >
            Reset to show everyone
          </Button>
        </div>
      </div>
    </form>
  );
}

export default function DiscoveryPreferencesPage() {
  const { user } = useMe();
  const query = useQuery<DiscoveryData>(`discovery-prefs:${user.id}`, async () => {
    const [prefs, interests] = await Promise.all([loadPreferences(user.id), loadInterestCatalog()]);
    return { prefs, interests };
  });

  return (
    <Page>
      <PageHeader
        title="Discovery preferences"
        back="/settings"
        backLabel="Settings"
        lede="These decide who appears in Discover. They are private: nobody sees what you filter by."
      />
      {query.error && !query.data ? (
        <ErrorState message={query.error} onRetry={() => void query.reload()} />
      ) : !query.data ? (
        <PageSpinner label="Loading your preferences" />
      ) : (
        <DiscoveryForm data={query.data} />
      )}
    </Page>
  );
}
