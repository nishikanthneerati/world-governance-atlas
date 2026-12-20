import type { Metadata } from "next";
import { Page, PageHeader } from "@/components/ui/page";
import { AdForm } from "@/components/ads/ad-form";

export const metadata: Metadata = { title: "Post an ad" };

export default function NewAdPage() {
  return (
    <Page>
      <PageHeader
        title="Post an ad"
        lede="Say what you would like to do, roughly where and when. Keep it short and specific."
        back="/ads"
        backLabel="Personal ads"
      />
      <AdForm />
    </Page>
  );
}
