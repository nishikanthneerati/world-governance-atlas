import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/app/wordmark";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Setup needed", robots: { index: false } };

export default function SetupPage() {
  return (
    <div className="mx-auto max-w-xl px-6 py-10">
      <Wordmark />
      <h1 className="mt-12 text-4xl">{isSupabaseConfigured ? "AFTER is connected" : "Connect AFTER to Supabase"}</h1>
      {isSupabaseConfigured ? (
        <p className="mt-4 text-ink-soft">
          The database connection is configured. <Link href="/register" className="text-wine underline underline-offset-4">Create an account</Link>.
        </p>
      ) : (
        <>
          <p className="mt-4 text-ink-soft">
            This deployment has no database connection yet, so sign-in and everything behind it is switched off.
          </p>
          <ol className="mt-6 list-decimal space-y-3 pl-5 text-ink-soft">
            <li>Create a Supabase project and run the migrations in <code className="text-ink">supabase/migrations</code>.</li>
            <li>
              Set <code className="text-ink">NEXT_PUBLIC_SUPABASE_URL</code>, <code className="text-ink">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> and{" "}
              <code className="text-ink">SUPABASE_SERVICE_ROLE_KEY</code> (see <code className="text-ink">.env.example</code>).
            </li>
            <li>Restart or redeploy the app.</li>
          </ol>
          <p className="mt-6 text-ink-soft">Step-by-step instructions are in <code className="text-ink">docs/SUPABASE_SETUP.md</code>.</p>
        </>
      )}
    </div>
  );
}
