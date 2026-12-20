"use client";

import { env } from "@/lib/env";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/utils";

/**
 * Web push for this device. Nothing here runs until the person presses "Enable": the browser
 * permission prompt is only ever shown in response to that click.
 */
export type PushSupport = { available: true } | { available: false; reason: string };

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return { available: false, reason: "Push notifications are only available in the browser." };
  if (!env.vapidPublicKey) {
    return { available: false, reason: "Push notifications are not set up on this server yet. In-app notifications still work." };
  }
  if (!window.isSecureContext) {
    return { available: false, reason: "Push notifications need a secure (https) connection." };
  }
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    const ua = navigator.userAgent;
    const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    return {
      available: false,
      reason: ios
        ? "On iPhone and iPad, push notifications only work after you add AFTER to your Home Screen and open it from there."
        : "This browser does not support push notifications.",
    };
  }
  return { available: true };
}

function decodeKey(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64Url + "=".repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

function encodeKey(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  let binary = "";
  for (const byte of new Uint8Array(buffer)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (!existing) {
    throw new Error("AFTER's background worker is not running in this browser yet. Reload the page and try again.");
  }
  if (existing.active) return existing;
  // Installed but not yet active: wait briefly rather than hanging forever.
  const ready = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 8000)),
  ]);
  if (!ready) throw new Error("AFTER's background worker is still starting. Wait a moment and try again.");
  return ready;
}

/** The current subscription on this device, or null. Never prompts. */
export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupport().available) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    return (await reg?.pushManager.getSubscription()) ?? null;
  } catch {
    return null;
  }
}

/** True if this device is subscribed and the browser permission is still granted. */
export async function isPushEnabled(): Promise<boolean> {
  if (!pushSupport().available || Notification.permission !== "granted") return false;
  return (await currentPushSubscription()) !== null;
}

/**
 * Ask for permission (must be called from a click), subscribe this device and store the
 * subscription against the signed-in account.
 */
export async function enablePush(userId: string): Promise<void> {
  const support = pushSupport();
  if (!support.available) throw new Error(support.reason);
  if (Notification.permission === "denied") {
    throw new Error("Notifications are blocked for AFTER in your browser settings. Allow them there, then try again.");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "You declined notifications. You can allow them later in your browser settings."
        : "Notifications were not allowed, so nothing was changed.",
    );
  }

  const reg = await registration();
  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    try {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeKey(env.vapidPublicKey),
      });
    } catch (err) {
      throw new Error(errorMessage(err, "This device could not be subscribed to push notifications."));
    }
  }

  const p256dh = encodeKey(subscription.getKey("p256dh"));
  const auth = encodeKey(subscription.getKey("auth"));
  if (!p256dh || !auth) {
    await subscription.unsubscribe().catch(() => undefined);
    throw new Error("This browser did not provide the keys needed for push notifications.");
  }

  const supabase = supabaseBrowser();
  // Endpoints are unique, and rows cannot be updated: replace any earlier row for this device.
  await supabase.from("push_subscriptions").delete().eq("user_id", userId).eq("endpoint", subscription.endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({
    user_id: userId,
    endpoint: subscription.endpoint,
    p256dh,
    auth,
    user_agent: navigator.userAgent.slice(0, 250),
  });
  if (error) {
    // Do not leave the browser subscribed to something the server knows nothing about.
    await subscription.unsubscribe().catch(() => undefined);
    throw new Error(
      /duplicate key/i.test(error.message)
        ? "This device is registered to a different account. Sign in to that account and turn push off there first."
        : errorMessage(error),
    );
  }
}

/** Unsubscribe this device and delete its stored subscription. */
export async function disablePush(userId: string): Promise<void> {
  const subscription = await currentPushSubscription();
  if (!subscription) return;
  const { error } = await supabaseBrowser()
    .from("push_subscriptions")
    .delete()
    .eq("user_id", userId)
    .eq("endpoint", subscription.endpoint);
  await subscription.unsubscribe().catch(() => undefined);
  if (error) throw new Error(errorMessage(error));
}
