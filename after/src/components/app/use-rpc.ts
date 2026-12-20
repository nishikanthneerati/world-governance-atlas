"use client";

import * as React from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/utils";

/** Call a Postgres function and return its value, or throw a readable Error. */
export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabaseBrowser().rpc(fn, args);
  if (error) throw new Error(errorMessage(error));
  return data as T;
}

interface QueryState<T> {
  data: T | null;
  error: string | null;
  /** True for the first load of a key and while reload() is running. */
  loading: boolean;
  reload: () => Promise<void>;
  setData: (updater: (prev: T | null) => T | null) => void;
}

/**
 * Load something when `key` changes, with loading and error state.
 * `key` must change whenever the loader's inputs change (e.g. `ads:${category}:${city}`).
 */
export function useQuery<T>(key: string, loader: () => Promise<T>): QueryState<T> {
  const [state, setState] = React.useState<{ key: string | null; data: T | null; error: string | null }>({
    key: null, data: null, error: null,
  });
  const [reloading, setReloading] = React.useState(false);
  const loaderRef = React.useRef(loader);
  React.useEffect(() => {
    loaderRef.current = loader;
  });

  React.useEffect(() => {
    let live = true;
    loaderRef.current().then(
      (value) => {
        if (live) setState({ key, data: value, error: null });
      },
      (err: unknown) => {
        if (live) setState({ key, data: null, error: errorMessage(err) });
      },
    );
    return () => {
      live = false;
    };
  }, [key]);

  const reload = React.useCallback(async () => {
    setReloading(true);
    try {
      const value = await loaderRef.current();
      setState({ key, data: value, error: null });
    } catch (err) {
      setState((s) => ({ ...s, key, error: errorMessage(err) }));
    } finally {
      setReloading(false);
    }
  }, [key]);

  const setData = React.useCallback((updater: (prev: T | null) => T | null) => {
    setState((s) => ({ ...s, data: updater(s.data) }));
  }, []);

  const current = state.key === key;
  return {
    data: current ? state.data : null,
    error: current ? state.error : null,
    loading: !current || reloading,
    reload,
    setData,
  };
}
