"use client";

import * as React from "react";
import { toast } from "sonner";
import { Download, Share } from "lucide-react";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Registers the service worker and tells the person when a new version is ready. */
export function ServiceWorkerRegistrar() {
  React.useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      deferredPrompt = e as BeforeInstallPromptEvent;
      notify();
    };
    const onInstalled = () => {
      deferredPrompt = null;
      notify();
      track("pwa_installed");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      let refreshing = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });
      const offerUpdate = (worker: ServiceWorker) => {
        toast("A new version of AFTER is ready", {
          duration: Infinity,
          action: { label: "Update", onClick: () => worker.postMessage({ type: "SKIP_WAITING" }) },
        });
      };
      void navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((reg) => {
          if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
          reg.addEventListener("updatefound", () => {
            const next = reg.installing;
            if (!next) return;
            next.addEventListener("statechange", () => {
              if (next.state === "installed" && navigator.serviceWorker.controller) offerUpdate(next);
            });
          });
          // Look for a new version whenever the app comes back to the foreground.
          document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible") void reg.update().catch(() => undefined);
          });
        })
        .catch(() => undefined);
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}

type InstallState = "installed" | "promptable" | "ios" | "unsupported";

function detect(): InstallState {
  if (typeof window === "undefined") return "unsupported";
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "installed";
  if (deferredPrompt) return "promptable";
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  if (ios) return "ios";
  return "unsupported";
}

export function useInstall() {
  const [state, setState] = React.useState<InstallState>("unsupported");
  React.useEffect(() => {
    const update = () => setState(detect());
    update();
    listeners.add(update);
    return () => {
      listeners.delete(update);
    };
  }, []);
  const install = React.useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") deferredPrompt = null;
    notify();
  }, []);
  return { state, install };
}

/** Install card for Settings. Explains the manual route where the browser offers no prompt. */
export function InstallCard() {
  const { state, install } = useInstall();
  if (state === "installed") {
    return <p className="text-sm text-ink-soft">AFTER is installed on this device.</p>;
  }
  if (state === "promptable") {
    return (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-soft">Add AFTER to your home screen. It opens full screen, like an app.</p>
        <Button variant="outline" onClick={() => void install()}>
          <Download className="size-4" aria-hidden /> Install AFTER
        </Button>
      </div>
    );
  }
  if (state === "ios") {
    return (
      <p className="text-sm text-ink-soft">
        To install on iPhone or iPad: open AFTER in Safari, tap <Share className="inline size-4 align-text-bottom" aria-label="Share" />,
        then choose <strong className="font-medium text-ink">Add to Home Screen</strong>.
      </p>
    );
  }
  return (
    <p className="text-sm text-ink-soft">
      Your browser has not offered to install AFTER. In Chrome or Edge, open the browser menu and choose
      <strong className="font-medium text-ink"> Install app</strong> or <strong className="font-medium text-ink">Add to Home screen</strong>.
      Firefox on desktop does not support installing web apps.
    </p>
  );
}
