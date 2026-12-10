"use client";

import { useEffect, useState } from "react";
import { useAppStore } from "@/store/useAppStore";

/**
 * For pages outside the course app (/login…): AppShell isn't mounted there, so nobody reads the
 * saved state nor applies the chosen theme — the page followed the system theme only, and was
 * always dark on a phone set to dark. This loads the saved state once (nothing must be written to
 * the store before: see « Ne rien écrire dans le store avant persist.rehydrate() » in CLAUDE.md)
 * and applies the theme to <html>, like AppShell. Returns true once the saved state is loaded.
 */
export function useStandaloneApp(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    Promise.resolve(useAppStore.persist.hasHydrated() ? undefined : useAppStore.persist.rehydrate()).finally(() => {
      if (alive) setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);
  const theme = useAppStore((s) => s.theme);
  useEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    if (theme === "auto") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
  }, [theme, ready]);
  return ready;
}
