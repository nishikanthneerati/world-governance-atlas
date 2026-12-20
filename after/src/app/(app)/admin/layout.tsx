import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { AdminNav } from "@/components/admin/admin-nav";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

/**
 * Second layer only. The real rule is in Postgres: every admin_* function raises unless the
 * caller is active staff. Anyone else gets the ordinary "nothing here" page, so the existence
 * of this area is not revealed.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) notFound();
  const { data: ok, error } = await supabase.rpc("is_admin");
  if (error || ok !== true) notFound();

  return (
    <div>
      <div className="border-b border-line bg-sand/50">
        <div className="mx-auto w-full max-w-5xl px-5 pt-4 sm:px-8">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-paper">
              <ShieldCheck className="size-5" aria-hidden />
            </span>
            <p className="text-sm leading-snug">
              <span className="block font-semibold uppercase tracking-wide text-ink">Admin</span>
              <span className="block text-ink-soft">Staff only. What you open and do here is recorded in the audit log.</span>
            </p>
          </div>
          <div className="mt-3 pb-2"><AdminNav /></div>
        </div>
      </div>
      {children}
    </div>
  );
}
