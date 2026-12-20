import type { Metadata } from "next";
import { LikesScreen } from "./likes-screen";

export const metadata: Metadata = { title: "Likes" };

export default async function LikesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { tab } = await searchParams;
  return <LikesScreen initialTab={tab === "matches" ? "matches" : "likes"} />;
}
