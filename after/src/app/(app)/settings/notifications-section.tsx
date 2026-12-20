"use client";

import * as React from "react";
import { toast } from "sonner";
import { useMe } from "@/components/app/auth-provider";
import { useQuery } from "@/components/app/use-rpc";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { Section } from "@/components/ui/page";
import { SwitchRow } from "@/components/ui/switch";
import type { useSettingsEditor } from "@/components/profile-editor/privacy-controls";
import { disablePush, enablePush, isPushEnabled, pushSupport } from "@/lib/push";
import { errorMessage } from "@/lib/utils";

type PushState = { kind: "unavailable"; reason: string } | { kind: "blocked" } | { kind: "on" } | { kind: "off" };

async function readPushState(): Promise<PushState> {
  const support = pushSupport();
  if (!support.available) return { kind: "unavailable", reason: support.reason };
  if (Notification.permission === "denied") return { kind: "blocked" };
  return { kind: (await isPushEnabled()) ? "on" : "off" };
}

function PushRow() {
  const { user } = useMe();
  const query = useQuery<PushState>("push-state", readPushState);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const state = query.data;

  async function toggle(enable: boolean) {
    setBusy(true);
    setError(null);
    try {
      if (enable) await enablePush(user.id);
      else await disablePush(user.id);
      toast.success(enable ? "Push notifications are on for this device" : "Push notifications are off for this device");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      await query.reload();
      setBusy(false);
    }
  }

  return (
    <div className="py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-medium">Push notifications on this device</p>
          <p className="mt-0.5 text-sm text-ink-soft">
            {!state
              ? "Checking this device."
              : state.kind === "unavailable"
                ? state.reason
                : state.kind === "blocked"
                  ? "Notifications are blocked for AFTER in your browser settings. Allow them there, then come back to turn push on."
                  : state.kind === "on"
                    ? "On. Alerts never include names or message text, only that something is waiting."
                    : "Off. If you turn this on, your browser will ask for permission. Alerts never include names or message text."}
          </p>
        </div>
        {!state ? (
          <Skeleton className="h-11 w-28 rounded-full" />
        ) : state.kind === "on" ? (
          <Button variant="outline" size="sm" className="h-11" loading={busy} onClick={() => void toggle(false)}>Turn off</Button>
        ) : state.kind === "off" ? (
          <Button variant="outline" size="sm" className="h-11" loading={busy} onClick={() => void toggle(true)}>Enable</Button>
        ) : null}
      </div>
      <div aria-live="polite">
        {error ? <p role="alert" className="mt-2 text-sm text-danger">{error}</p> : null}
      </div>
    </div>
  );
}

export function NotificationsSection({ editor }: { editor: ReturnType<typeof useSettingsEditor> }) {
  const { values, set } = editor;
  return (
    <Section title="Notifications" description="Choose what AFTER tells you about. These apply in the app and to push alerts.">
      <div className="divide-y divide-line/70">
        <SwitchRow id="notify-likes" label="Likes" hint="When someone likes you." checked={values.notify_likes} onCheckedChange={(v) => void set("notify_likes", v)} />
        <SwitchRow id="notify-matches" label="Matches" hint="When a like becomes a match." checked={values.notify_matches} onCheckedChange={(v) => void set("notify_matches", v)} />
        <SwitchRow id="notify-messages" label="Messages" hint="When a match sends you a message." checked={values.notify_messages} onCheckedChange={(v) => void set("notify_messages", v)} />
        <SwitchRow
          id="notify-ad-interest"
          label="Personal Ad interest"
          hint="When someone is interested in one of your ads."
          checked={values.notify_ad_interest}
          onCheckedChange={(v) => void set("notify_ad_interest", v)}
        />
        <PushRow />
      </div>
    </Section>
  );
}
