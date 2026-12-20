import type { Metadata } from "next";
import { Wordmark } from "@/components/app/wordmark";

export const metadata: Metadata = { title: "Offline", robots: { index: false } };

/** Precached by the service worker and shown when a page cannot be fetched. Contains no personal data. */
export default function OfflinePage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-10">
      <Wordmark href={null} />
      <main className="flex flex-1 flex-col justify-center">
        <h1 className="text-4xl">You are offline</h1>
        <p className="mt-4 text-ink-soft">
          AFTER needs a connection to show profiles and messages. Nothing private is stored on this device, so there is
          nothing to show until you are back online.
        </p>
        <a href="/discover" className="mt-8 inline-flex h-12 items-center justify-center rounded-full bg-wine px-6 font-medium text-paper">
          Try again
        </a>
      </main>
    </div>
  );
}
