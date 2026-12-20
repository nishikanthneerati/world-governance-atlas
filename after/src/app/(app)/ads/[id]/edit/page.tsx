import type { Metadata } from "next";
import { EditAd } from "@/components/ads/edit-ad";

export const metadata: Metadata = { title: "Edit ad" };

export default async function EditAdPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditAd id={id} />;
}
