"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Page, PageHeader } from "@/components/ui/page";
import { BrowseAds } from "@/components/ads/browse-ads";
import { MyAds } from "@/components/ads/my-ads";
import { cn } from "@/lib/utils";

const TABS = [
  { value: "browse", label: "Browse" },
  { value: "mine", label: "My ads" },
] as const;
type Tab = (typeof TABS)[number]["value"];

export function AdsView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab: Tab = params.get("tab") === "mine" ? "mine" : "browse";
  const tabRefs = React.useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});

  function select(next: Tab) {
    router.replace(next === "mine" ? `${pathname}?tab=mine` : pathname, { scroll: false });
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next: Tab = tab === "browse" ? "mine" : "browse";
    select(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <Page>
      <PageHeader
        title="Personal ads"
        lede="Short notices from people with a plan in mind. Answer one, or write your own."
        action={
          <Button asChild size="sm" className="h-11">
            <Link href="/ads/new">
              <Plus className="size-4" aria-hidden /> Post an ad
            </Link>
          </Button>
        }
      />

      <div role="tablist" aria-label="Personal ads" className="mb-5 flex gap-6 border-b border-line" onKeyDown={onKeyDown}>
        {TABS.map((t) => {
          const selected = tab === t.value;
          return (
            <button
              key={t.value}
              ref={(el) => {
                tabRefs.current[t.value] = el;
              }}
              type="button"
              role="tab"
              id={`ads-tab-${t.value}`}
              aria-selected={selected}
              aria-controls={`ads-panel-${t.value}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(t.value)}
              className={cn(
                "-mb-px inline-flex min-h-12 items-center border-b-2 px-1 text-[0.95rem] font-medium transition-colors",
                selected ? "border-wine text-ink" : "border-transparent text-ink-soft hover:text-ink",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`ads-panel-${tab}`} aria-labelledby={`ads-tab-${tab}`}>
        {tab === "browse" ? <BrowseAds /> : <MyAds />}
      </div>
    </Page>
  );
}
