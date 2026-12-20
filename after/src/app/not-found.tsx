import Link from "next/link";
import { Wordmark } from "@/components/app/wordmark";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-10">
      <Wordmark />
      <main className="flex flex-1 flex-col justify-center">
        <h1 className="text-4xl">Nothing here</h1>
        <p className="mt-4 text-ink-soft">That page does not exist, or it is no longer available to you.</p>
        <Button asChild className="mt-8 self-start"><Link href="/discover">Back to Discover</Link></Button>
      </main>
    </div>
  );
}
