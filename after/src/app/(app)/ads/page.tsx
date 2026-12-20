import { Suspense } from "react";
import type { Metadata } from "next";
import { PageSpinner } from "@/components/ui/feedback";
import { AdsView } from "@/components/ads/ads-view";

export const metadata: Metadata = { title: "Personal ads" };

export default function AdsPage() {
  return (
    <Suspense fallback={<PageSpinner label="Loading ads" />}>
      <AdsView />
    </Suspense>
  );
}
