import type { Metadata } from "next";
import { Conversation } from "@/components/chat/conversation";

// Deliberately generic: names and message text never go into the tab title.
export const metadata: Metadata = { title: "Conversation" };

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Conversation key={id} id={id} />;
}
