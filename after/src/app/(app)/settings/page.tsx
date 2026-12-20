"use client";

import Link from "next/link";
import { BadgeCheck, ChevronRight, SlidersHorizontal } from "lucide-react";
import { useMe } from "@/components/app/auth-provider";
import { InstallCard } from "@/components/app/pwa";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { SwitchRow } from "@/components/ui/switch";
import { PrivacySwitches, VisibilityCards, useSettingsEditor } from "@/components/profile-editor/privacy-controls";
import { setAnalyticsOptOut } from "@/lib/analytics";
import { AccentPicker } from "@/components/app/theme-picker";
import { AccountSection } from "./account-section";
import { BlockedSection } from "./blocked-section";
import { NotificationsSection } from "./notifications-section";

function RowLink({ href, icon, title, detail }: { href: string; icon?: React.ReactNode; title: string; detail?: string }) {
  return (
    <Link href={href} className="-mx-2 flex min-h-14 items-center gap-3 rounded-control px-2 py-2 hover:bg-sand/60">
      {icon ? <span className="grid size-10 shrink-0 place-items-center rounded-full bg-blush/70 text-wine">{icon}</span> : null}
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        {detail ? <span className="block text-sm text-ink-soft">{detail}</span> : null}
      </span>
      <ChevronRight className="size-4 shrink-0 text-ink-faint" aria-hidden />
    </Link>
  );
}

export default function SettingsPage() {
  const { profile } = useMe();
  const editor = useSettingsEditor();

  return (
    <Page>
      <PageHeader title="Settings" back="/me" backLabel="Profile" />
      <div className="space-y-5">
        <Section title="Privacy" description="Changes save as soon as you make them.">
          <VisibilityCards editor={editor} name="settings-visibility" />
          <div className="mt-3">
            <PrivacySwitches editor={editor} idPrefix="settings-privacy" />
          </div>
        </Section>

        <Section title="Discovery preferences">
          <RowLink
            href="/settings/discovery"
            icon={<SlidersHorizontal className="size-5" aria-hidden />}
            title="Who you see in Discover"
            detail="Age range, gender, distance, intentions, city and interests."
          />
        </Section>

        <NotificationsSection editor={editor} />

        <BlockedSection />

        <Section title="Verification">
          <RowLink
            href="/settings/verification"
            icon={<BadgeCheck className="size-5" aria-hidden />}
            title={profile.is_verified ? "Your photos are verified" : "Get photo verified"}
            detail={
              profile.is_verified
                ? "A moderator matched a selfie to your profile photos."
                : "A moderator compares a selfie with your profile photos."
            }
          />
        </Section>

        <Section title="Appearance" description="Pick the neon the app is lit with. Saved on this device.">
          <AccentPicker />
        </Section>

        <Section title="App">
          <InstallCard />
        </Section>

        <Section title="Analytics">
          <SwitchRow
            id="analytics-allowed"
            label="Help improve AFTER with usage data"
            hint="Counts of actions such as “like sent”, tied to an account number. Never message text, names, photos or location. Turn off to opt out."
            checked={!editor.values.analytics_opt_out}
            onCheckedChange={(allowed) => {
              // Stop (or resume) sending straight away, and undo that if the save fails.
              setAnalyticsOptOut(!allowed);
              void editor.set("analytics_opt_out", !allowed, allowed ? "Analytics turned on" : "You have opted out of analytics").then((ok) => {
                if (!ok) setAnalyticsOptOut(allowed);
              });
            }}
          />
        </Section>

        <AccountSection />

        <Section title="Help and policies">
          <ul className="divide-y divide-line/70">
            {[
              { href: "/safety", label: "Safety advice" },
              { href: "/guidelines", label: "Community guidelines" },
              { href: "/privacy", label: "Privacy notice" },
              { href: "/terms", label: "Terms" },
            ].map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="-mx-2 flex min-h-12 items-center justify-between gap-3 rounded-control px-2 hover:bg-sand/60">
                  {link.label}
                  <ChevronRight className="size-4 shrink-0 text-ink-faint" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </Page>
  );
}
