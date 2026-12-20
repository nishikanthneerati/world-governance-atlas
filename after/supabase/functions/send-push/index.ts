// Supabase Edge Function: deliver a web push when a row is inserted into public.notifications.
//
// Wire it up with a Database Webhook (Database → Webhooks → table `notifications`, event INSERT,
// type "Supabase Edge Function" → send-push) and add the header `x-webhook-secret: <PUSH_WEBHOOK_SECRET>`.
//
// Secrets (supabase secrets set ...):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto: address), PUSH_WEBHOOK_SECRET
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to every function automatically.
//
// Privacy: the payload is deliberately generic. No names, no message text, nothing that would be
// awkward on a lock screen.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";

type NotificationRow = {
  id: string;
  user_id: string;
  type: string;
  entity_id: string | null;
  data: Record<string, unknown> | null;
};

const COPY: Record<string, { body: string; url: (n: NotificationRow) => string }> = {
  match: {
    body: "You have a new match.",
    url: (n) => (typeof n.data?.conversation_id === "string" ? `/messages/${n.data.conversation_id}` : "/messages"),
  },
  message: { body: "You have a new message.", url: (n) => (n.entity_id ? `/messages/${n.entity_id}` : "/messages") },
  like: { body: "Someone likes you.", url: () => "/likes" },
  ad_interest: { body: "Someone is interested in your ad.", url: () => "/likes" },
  photo_request: { body: "You have a new request.", url: () => "/notifications" },
  photo_granted: { body: "Something was shared with you.", url: () => "/notifications" },
  verification: { body: "Your verification was reviewed.", url: () => "/notifications" },
  moderation: { body: "There is an update about your account.", url: () => "/notifications" },
};

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const secret = Deno.env.get("PUSH_WEBHOOK_SECRET");
  if (!secret || req.headers.get("x-webhook-secret") !== secret) {
    return new Response("Unauthorized", { status: 401 });
  }

  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const subject = Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@example.com";
  if (!publicKey || !privateKey) return new Response("VAPID keys are not configured", { status: 503 });
  webpush.setVapidDetails(subject, publicKey, privateKey);

  const payload = await req.json().catch(() => null);
  const row = payload?.record as NotificationRow | undefined;
  if (!row?.user_id || !row.type) return new Response("Bad payload", { status: 400 });

  const copy = COPY[row.type];
  if (!copy) return Response.json({ sent: 0, skipped: "type" });

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { data: subs, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", row.user_id);
  if (error) return new Response(error.message, { status: 500 });

  const body = JSON.stringify({ title: "AFTER", body: copy.body, url: copy.url(row), tag: row.type });
  let sent = 0;
  const expired: string[] = [];
  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 3600 });
        sent += 1;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) expired.push(s.id);
      }
    }),
  );
  if (expired.length) await supabase.from("push_subscriptions").delete().in("id", expired);

  return Response.json({ sent, removed: expired.length });
});
