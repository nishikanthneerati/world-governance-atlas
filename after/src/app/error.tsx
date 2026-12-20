"use client";

import { Button } from "@/components/ui/button";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <h1 className="text-4xl">Something went wrong</h1>
      <p className="mt-4 text-ink-soft">The page hit an unexpected problem. Your data is safe. Try again.</p>
      <Button className="mt-8 self-start" onClick={reset}>Try again</Button>
    </div>
  );
}
