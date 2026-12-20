import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function json(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

/** The request must come from a page on this site: cookies alone are not proof of intent. */
function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const allowed = new Set<string>();
  const host = request.headers.get("host");
  if (host) allowed.add(host.toLowerCase());
  // Behind a proxy the public host arrives here. It is only trusted because the deployment's
  // proxy sets it; a browser cannot set it on a cross-site request.
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (forwarded) allowed.add(forwarded.toLowerCase());
  if (env.siteUrl) {
    try {
      allowed.add(new URL(env.siteUrl).host.toLowerCase());
    } catch {
      // Misconfigured site URL: fall back to the request host.
    }
  }
  return allowed.has(originHost);
}

/** Remove every object under `{bucket}/{folder}/`. */
async function emptyFolder(admin: SupabaseClient, bucket: string, folder: string): Promise<void> {
  for (let round = 0; round < 50; round += 1) {
    const { data, error } = await admin.storage.from(bucket).list(folder, { limit: 1000 });
    if (error) throw new Error(`list ${bucket}: ${error.message}`);
    const paths = (data ?? []).filter((entry) => entry.id !== null).map((entry) => `${folder}/${entry.name}`);
    if (paths.length === 0) return;
    const { error: removeError } = await admin.storage.from(bucket).remove(paths);
    if (removeError) throw new Error(`remove ${bucket}: ${removeError.message}`);
    if (paths.length < 1000) return;
  }
}

/** Remove the images and voice notes this person sent in conversations. */
async function removeSentChatMedia(admin: SupabaseClient, userId: string): Promise<void> {
  const pageSize = 1000;
  const paths: string[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await admin
      .from("messages")
      .select("media_path")
      .eq("sender_id", userId)
      .not("media_path", "is", null)
      .order("id")
      .range(from, from + pageSize - 1);
    if (error) throw new Error(`messages: ${error.message}`);
    const rows = (data ?? []) as Array<{ media_path: string | null }>;
    for (const row of rows) if (row.media_path) paths.push(row.media_path);
    if (rows.length < pageSize) break;
  }
  for (let i = 0; i < paths.length; i += 500) {
    const { error } = await admin.storage.from("chat-media").remove(paths.slice(i, i + 500));
    if (error) throw new Error(`remove chat-media: ${error.message}`);
  }
}

async function sendGoodbyeEmail(to: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return;
  try {
    const { Resend } = await import("resend");
    await new Resend(apiKey).emails.send({
      from,
      to,
      subject: "Your AFTER account was deleted",
      text: [
        "Your AFTER account has been deleted, as you asked.",
        "",
        "Your profile, photos, matches, messages and settings have been removed. This cannot be undone.",
        "",
        "If you did not ask for this, reply to this email straight away.",
      ].join("\n"),
    });
  } catch {
    // The account is already gone. A failed courtesy email must never surface as an error.
  }
}

/**
 * Permanently delete the signed-in person's account. The account id always comes from the
 * session cookie; nothing in the request body can point this at anyone else.
 */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return json({ error: "This request did not come from AFTER." }, 403);
  }

  const supabase = await supabaseServer();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) {
    return json({ error: "Sign in to delete your account." }, 401);
  }
  const userId = auth.user.id;
  const email = auth.user.email ?? null;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const confirm = typeof body === "object" && body !== null ? (body as { confirm?: unknown }).confirm : undefined;
  if (confirm !== "DELETE") {
    return json({ error: "Type DELETE to confirm." }, 400);
  }

  const admin = supabaseAdmin();
  if (!admin) {
    return json(
      {
        error:
          "Account deletion is not available because SUPABASE_SERVICE_ROLE_KEY is not configured on the server. Contact support to have your account removed.",
      },
      503,
    );
  }

  // Files first: once the rows are gone there is no record of which chat files were theirs.
  try {
    await removeSentChatMedia(admin, userId);
    await emptyFolder(admin, "photos", userId);
    await emptyFolder(admin, "verification", userId);
  } catch (err) {
    console.error("account delete: storage cleanup failed", err instanceof Error ? err.message : "unknown error");
    return json({ error: "We could not remove your files, so your account was not deleted. Try again in a moment." }, 500);
  }

  // Deleting the auth user cascades to the profile and every row that hangs off it.
  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) {
    console.error("account delete: deleteUser failed", deleteError.message);
    return json({ error: "Your account could not be deleted right now. Try again in a moment." }, 500);
  }

  // Clear the session cookies. The session is already invalid, so a failure here is harmless.
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);

  if (email) await sendGoodbyeEmail(email);

  return json({ ok: true }, 200);
}
