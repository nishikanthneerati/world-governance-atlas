import "server-only";

import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

/** Everything AFTER holds about the signed-in person, as a JSON download. */
export async function GET() {
  const supabase = await supabaseServer();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) {
    return NextResponse.json({ error: "Sign in to download your data." }, { status: 401, headers: NO_STORE });
  }

  // Runs as the signed-in person: the function only ever returns their own rows.
  const { data, error } = await supabase.rpc("export_my_data");
  if (error) {
    return NextResponse.json(
      { error: "Your data could not be exported right now. Try again." },
      { status: 500, headers: NO_STORE },
    );
  }

  const body = JSON.stringify(
    {
      account: {
        id: auth.user.id,
        email: auth.user.email ?? null,
        phone: auth.user.phone || null,
        created_at: auth.user.created_at,
        last_sign_in_at: auth.user.last_sign_in_at ?? null,
      },
      ...(data as Record<string, unknown>),
    },
    null,
    2,
  );

  return new NextResponse(body, {
    status: 200,
    headers: {
      ...NO_STORE,
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="after-data-export.json"',
      "X-Content-Type-Options": "nosniff",
    },
  });
}
