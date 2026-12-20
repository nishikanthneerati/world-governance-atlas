"use client";

import * as React from "react";
import type { User } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabase/client";
import { identifyForAnalytics, setAnalyticsOptOut } from "@/lib/analytics";
import { clearSignedUrls } from "@/lib/media";
import type { MyProfile, UserSettings } from "@/lib/types";

interface AuthState {
  loading: boolean;
  user: User | null;
  profile: MyProfile | null;
  settings: UserSettings | null;
  error: string | null;
  /** Re-read profile and settings after an edit. */
  refresh: () => Promise<void>;
  signOut: (scope?: "local" | "global" | "others") => Promise<void>;
}

const AuthContext = React.createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = React.useState(true);
  const [user, setUser] = React.useState<User | null>(null);
  const [profile, setProfile] = React.useState<MyProfile | null>(null);
  const [settings, setSettings] = React.useState<UserSettings | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async (u: User | null) => {
    if (!u) {
      setProfile(null);
      setSettings(null);
      setLoading(false);
      return;
    }
    const supabase = supabaseBrowser();
    const [p, s] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", u.id).maybeSingle(),
      supabase.from("user_settings").select("*").eq("user_id", u.id).maybeSingle(),
    ]);
    if (p.error || s.error) {
      setError((p.error ?? s.error)?.message ?? "Could not load your account");
    } else {
      setError(null);
      setProfile((p.data as MyProfile | null) ?? null);
      const st = (s.data as UserSettings | null) ?? null;
      setSettings(st);
      setAnalyticsOptOut(Boolean(st?.analytics_opt_out));
      identifyForAnalytics(u.id);
    }
    setLoading(false);
  }, []);

  React.useEffect(() => {
    const supabase = supabaseBrowser();
    let live = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (!live) return;
      setUser(data.user);
      void load(data.user);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!live) return;
      if (event === "SIGNED_OUT") {
        clearSignedUrls();
        identifyForAnalytics(null);
        setUser(null);
        setProfile(null);
        setSettings(null);
        return;
      }
      if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        const next = session?.user ?? null;
        setUser((prev) => (prev?.id === next?.id ? prev : next));
      }
    });
    return () => {
      live = false;
      sub.subscription.unsubscribe();
    };
  }, [load]);

  const refresh = React.useCallback(async () => {
    const { data } = await supabaseBrowser().auth.getUser();
    setUser(data.user);
    await load(data.user);
  }, [load]);

  const signOut = React.useCallback(async (scope: "local" | "global" | "others" = "local") => {
    await supabaseBrowser().auth.signOut({ scope });
    if (scope !== "others") {
      clearSignedUrls();
      // A full navigation drops every in-memory trace of the signed-in session.
      window.location.assign("/login");
    }
  }, []);

  const value = React.useMemo<AuthState>(
    () => ({ loading, user, profile, settings, error, refresh, signOut }),
    [loading, user, profile, settings, error, refresh, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/** For pages inside the app shell, where the shell guarantees a finished profile. */
export function useMe(): { user: User; profile: MyProfile; settings: UserSettings | null; refresh: () => Promise<void> } {
  const { user, profile, settings, refresh } = useAuth();
  if (!user || !profile) throw new Error("useMe used before the account finished loading");
  return { user, profile, settings, refresh };
}
