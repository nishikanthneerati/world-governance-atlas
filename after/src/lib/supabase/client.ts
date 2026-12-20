"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

let client: SupabaseClient | null = null;

/** One browser client per tab. Sessions live in cookies so the server can read them too. */
export function supabaseBrowser(): SupabaseClient {
  if (!client) {
    client = createBrowserClient(
      env.supabaseUrl || "http://localhost:54321",
      env.supabaseAnonKey || "missing-anon-key",
    );
  }
  return client;
}
