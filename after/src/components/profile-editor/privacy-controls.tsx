"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useMe } from "@/components/app/auth-provider";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { Field, FormError, Input } from "@/components/ui/field";
import { SwitchRow } from "@/components/ui/switch";
import { supabaseBrowser } from "@/lib/supabase/client";
import { VISIBILITY_OPTIONS, type ProfileVisibility } from "@/lib/constants";
import { cn, errorMessage } from "@/lib/utils";
import type { UserSettings } from "@/lib/types";
import { ensureOk } from "./data";

export type SettingsValues = Omit<UserSettings, "user_id">;
type SettingKey = keyof SettingsValues;

const DEFAULTS: SettingsValues = {
  profile_visibility: "everyone",
  show_last_active: true,
  show_distance: true,
  read_receipts: true,
  notify_likes: true,
  notify_matches: true,
  notify_messages: true,
  notify_ad_interest: true,
  analytics_opt_out: false,
};

/**
 * Settings that save the moment they change. The new value shows immediately and is rolled
 * back, with a message, if the database refuses it.
 */
export function useSettingsEditor() {
  const { user, settings, refresh } = useMe();
  const [overrides, setOverrides] = React.useState<Partial<SettingsValues>>({});
  const [saving, setSaving] = React.useState<SettingKey | null>(null);
  const values: SettingsValues = { ...DEFAULTS, ...(settings ?? {}), ...overrides };

  const clear = React.useCallback((key: SettingKey) => {
    setOverrides((o) => {
      const next = { ...o };
      delete next[key];
      return next;
    });
  }, []);

  const set = React.useCallback(
    async <K extends SettingKey>(key: K, value: SettingsValues[K], savedMessage?: string): Promise<boolean> => {
      setOverrides((o) => ({ ...o, [key]: value }));
      setSaving(key);
      try {
        const res = await supabaseBrowser()
          .from("user_settings")
          .update({ [key]: value })
          .eq("user_id", user.id)
          .select("user_id");
        ensureOk(res);
        if (!res.data || res.data.length === 0) throw new Error("Your settings could not be found. Reload and try again.");
        await refresh();
        // The saved value is now the source of truth again.
        clear(key);
        if (savedMessage) toast.success(savedMessage);
        return true;
      } catch (err) {
        clear(key);
        toast.error(errorMessage(err, "That setting was not saved. Try again."));
        return false;
      } finally {
        setSaving(null);
      }
    },
    [user.id, refresh, clear],
  );

  return { values, set, saving };
}

type Editor = ReturnType<typeof useSettingsEditor>;

export function VisibilityCards({ editor, name = "profile-visibility" }: { editor: Editor; name?: string }) {
  const current = editor.values.profile_visibility;
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">Who can see your profile</legend>
      {VISIBILITY_OPTIONS.map((option) => (
        <label
          key={option.value}
          className={cn(
            "flex min-h-14 cursor-pointer items-start gap-3 rounded-control border px-4 py-3 transition-colors",
            current === option.value ? "border-wine bg-blush/50" : "border-line bg-paper hover:border-ink-faint",
          )}
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={current === option.value}
            onChange={() => void editor.set("profile_visibility", option.value as ProfileVisibility, `Profile set to ${option.label.toLowerCase()}`)}
            className="mt-1 size-4 accent-wine"
          />
          <span>
            <span className="block font-medium">{option.label}</span>
            <span className="block text-sm text-ink-soft">{option.hint}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function PrivacySwitches({ editor, idPrefix = "privacy" }: { editor: Editor; idPrefix?: string }) {
  const { values, set } = editor;
  return (
    <div className="divide-y divide-line/70">
      <SwitchRow
        id={`${idPrefix}-last-active`}
        label="Show when I was recently active"
        hint="Others only ever see “active recently”, never an exact time."
        checked={values.show_last_active}
        onCheckedChange={(v) => void set("show_last_active", v)}
      />
      <SwitchRow
        id={`${idPrefix}-distance`}
        label="Show my approximate distance"
        hint="A rough range such as “about 10 km away”. Your location itself is never shown."
        checked={values.show_distance}
        onCheckedChange={(v) => void set("show_distance", v)}
      />
      <SwitchRow
        id={`${idPrefix}-read-receipts`}
        label="Read receipts"
        hint="Let matches see when you have read their messages. When off, you do not see theirs either."
        checked={values.read_receipts}
        onCheckedChange={(v) => void set("read_receipts", v)}
      />
    </div>
  );
}

// ---- Contact blocking ---------------------------------------------------------------------------

interface BlockedContact {
  id: string;
  kind: "email" | "phone";
  label: string;
}

async function loadBlockedContacts(userId: string): Promise<BlockedContact[]> {
  const res = await supabaseBrowser()
    .from("blocked_contacts")
    .select("id, kind, label, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  ensureOk(res);
  return (res.data ?? []) as BlockedContact[];
}

/**
 * Block people by email or phone before they ever find you. Only a one-way fingerprint and a
 * masked label are stored, so the list shows "j•••@example.com" rather than the address itself.
 */
export function BlockedContacts({ idPrefix = "blocked-contact" }: { idPrefix?: string }) {
  const { user } = useMe();
  const query = useQuery<BlockedContact[]>(`blocked-contacts:${user.id}`, () => loadBlockedContacts(user.id));
  const [contact, setContact] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [removing, setRemoving] = React.useState<string | null>(null);

  // Not a <form>: this block is also used inside the onboarding step's own form.
  async function add() {
    setError(null);
    if (!contact.trim()) return setError("Enter an email address or a phone number with country code.");
    setBusy(true);
    try {
      await rpc("add_blocked_contact", { p_contact: contact.trim() });
      setContact("");
      await query.reload();
      toast.success("Contact blocked");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: BlockedContact) {
    setRemoving(item.id);
    try {
      ensureOk(await supabaseBrowser().from("blocked_contacts").delete().eq("id", item.id).eq("user_id", user.id));
      query.setData((prev) => (prev ?? []).filter((c) => c.id !== item.id));
      toast.success("Contact unblocked");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRemoving(null);
    }
  }

  return (
    <div>
      <div className="space-y-3">
        <Field
          label="Email or phone number to block"
          htmlFor={`${idPrefix}-input`}
          hint="For example an ex, a colleague or a relative. They will never see you and you will never see them. Include the country code for phone numbers, such as +44."
        >
          <div className="flex gap-2">
            <Input
              id={`${idPrefix}-input`}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={120}
              aria-invalid={error ? true : undefined}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (!busy) void add();
                }
              }}
            />
            <Button variant="outline" loading={busy} className="shrink-0" onClick={() => void add()}>Block</Button>
          </div>
        </Field>
        <FormError message={error} />
      </div>

      <div className="mt-4">
        {query.error && !query.data ? (
          <p role="alert" className="text-sm text-danger">
            Your blocked contacts did not load.{" "}
            <button type="button" className="underline underline-offset-4" onClick={() => void query.reload()}>Try again</button>
          </p>
        ) : !query.data ? (
          <Skeleton className="h-11" />
        ) : query.data.length === 0 ? (
          <p className="text-sm text-ink-soft">You have not blocked any contacts.</p>
        ) : (
          <ul className="divide-y divide-line/70" aria-label="Blocked contacts">
            {query.data.map((item) => (
              <li key={item.id} className="flex min-h-12 items-center justify-between gap-3 py-1">
                <span className="min-w-0 truncate">
                  <span className="text-ink">{item.label}</span>
                  <span className="ml-2 text-sm text-ink-faint">{item.kind === "email" ? "Email" : "Phone"}</span>
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-11 shrink-0"
                  loading={removing === item.id}
                  aria-label={`Unblock ${item.label}`}
                  onClick={() => void remove(item)}
                >
                  {removing === item.id ? null : <Trash2 className="size-4" aria-hidden />} Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
