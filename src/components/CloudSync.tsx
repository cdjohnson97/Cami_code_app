"use client";

import { apiFetch, SESSION_PERDUE } from "@/lib/api";
import { useEffect, useRef } from "react";
import { sessionActuelle, terminerConnexion } from "@/lib/authClient";
import { pontNatif } from "@/lib/plateforme";
import { signOutSafely } from "@/lib/signOut";
import { alertError } from "@/lib/swal";
import { cloudEnabled } from "@/lib/cloud/config";
import {
  mergeProgress,
  pickPreferences,
  pickProgress,
  type PreferencesData,
  type ProgressData,
} from "@/lib/cloud/shape";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";

type RemoteData = {
  role: "student" | "teacher" | "admin";
  progress: Partial<ProgressData> | null;
  preferences: Partial<PreferencesData> | null;
};

/**
 * Mounted once near the root of the app. Renders nothing — it only:
 *  1. reads the Auth.js session into useAuthStore,
 *  2. on sign-in, pulls this account's progress + preferences from MongoDB (via /api/me) and
 *     loads them into useAppStore — or seeds MongoDB from local state the first time,
 *  3. afterwards, debounced-pushes whichever of the two documents actually changed.
 * A complete no-op (and safe to mount) when the cloud backend isn't configured.
 */
export function CloudSync() {
  const setUser = useAuthStore((s) => s.setUser);
  const setIsAdmin = useAuthStore((s) => s.setIsAdmin);
  const setAuthLoading = useAuthStore((s) => s.setAuthLoading);
  const setUnreachable = useAuthStore((s) => s.setUnreachable);
  const setSyncStatus = useAuthStore((s) => s.setSyncStatus);
  const user = useAuthStore((s) => s.user);

  const pulledForUser = useRef<string | null>(null);
  // Pushing is only allowed once the pull for this user has landed — otherwise a state change
  // during the pull (e.g. recordVisit) would overwrite the account's saved progress with this
  // device's local one.
  const readyForUser = useRef<string | null>(null);
  const lastPushed = useRef<{ progress: string | null; preferences: string | null }>({
    progress: null,
    preferences: null,
  });
  const schedulePush = useRef<(() => void) | null>(null);

  // 1. Read the session. Signing in/out goes through a full-page redirect, so there's no live session
  //    change to listen for. No answer (offline, sleeping server): the app stays open (see loginGate)
  //    and we ask again when the network is back, when the app is shown again, and every 30 s. A failed
  //    pull (step 2) is retried the same way: `setUser` with a new object runs it again.
  useEffect(() => {
    if (!cloudEnabled) {
      setAuthLoading(false);
      return;
    }
    let cancelled = false;
    let asking = false;
    const ask = () => {
      if (asking) return;
      asking = true;
      sessionActuelle()
        .then((u) => {
          if (!cancelled) setUser(u);
        })
        .catch(() => {
          if (!cancelled) setUnreachable(true);
        })
        .finally(() => {
          asking = false;
          if (!cancelled) setAuthLoading(false);
        });
    };
    ask();
    const again = () => {
      const { user: u, unreachable, syncStatus } = useAuthStore.getState();
      const pullFailed = !!u && syncStatus === "error" && readyForUser.current !== u.id;
      if (document.visibilityState === "visible" && navigator.onLine && (unreachable || pullFailed)) ask();
    };
    // La connexion a expiré : on le montre (« Se connecter »), au lieu d'un compte affiché qui n'enregistre plus rien.
    const lost = () => {
      pulledForUser.current = readyForUser.current = null;
      setUser(null);
    };
    window.addEventListener(SESSION_PERDUE, lost);
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", again);
    const retry = window.setInterval(again, 30_000);
    // Appli (PC, Android) : la connexion se fait dans le navigateur, qui rappelle l'appli avec un code
    // (kyacode://auth?code=…). Une fois le jeton rangé, on relit tout, comme après une connexion sur le site.
    const stop = pontNatif()?.surConnexion((code) => {
      void terminerConnexion(code).then((ok) => {
        if (ok) window.location.reload();
        else if (ok === false) void alertError("Le code de connexion n’a pas marché. Vérifie ta connexion internet, puis touche de nouveau « Se connecter ».");
      });
    });
    // Applis : l'espace classe, prof ou admin, affiché dans la même fenêtre, a demandé la déconnexion ou changé de thème.
    const stopEspace = pontNatif()?.surEspace?.((m) => {
      if (m.type === "theme") useAppStore.getState().setTheme(m.theme);
      else void signOutSafely().then((ok) => ok || signOutSafely({ force: true }));
    });
    return () => {
      cancelled = true;
      window.removeEventListener(SESSION_PERDUE, lost);
      window.removeEventListener("online", again);
      document.removeEventListener("visibilitychange", again);
      window.clearInterval(retry);
      stop?.();
      stopEspace?.();
    };
  }, [setUser, setAuthLoading, setUnreachable]);

  // 2. Pull once per sign-in.
  useEffect(() => {
    if (!user || !cloudEnabled) return;
    if (pulledForUser.current === user.id) return;
    pulledForUser.current = user.id;

    (async () => {
      setSyncStatus("syncing");
      try {
        const res = await apiFetch("/api/me", { cache: "no-store" });
        if (!res.ok) throw new Error(`GET /api/me → ${res.status}`);
        const remote = (await res.json()) as RemoteData;
        setIsAdmin(remote.role === "admin");
        useAuthStore.getState().setRole(remote.role ?? "student");

        // Progress: this device's and the account's are MERGED (see mergeProgress) — signing in
        // after the free first chapter must never erase what was done before signing in.
        // Preferences: the account wins field by field; fields it doesn't have yet (a newer
        // setting, or no document at all) keep this device's value.
        const local = useAppStore.getState();
        useAppStore.getState().hydrateFromRemote({
          ...(remote.progress ? mergeProgress(pickProgress(local), remote.progress) : pickProgress(local)),
          ...pickPreferences(local),
          ...(remote.preferences ?? {}),
        });

        // Push right after the pull whenever the merge may have added something the account
        // doesn't have yet (null = "never pushed" → the push below sends it).
        const state = useAppStore.getState();
        lastPushed.current = {
          progress: null,
          preferences: remote.preferences && JSON.stringify(remote.preferences) === JSON.stringify(pickPreferences(state))
            ? JSON.stringify(pickPreferences(state))
            : null,
        };
        readyForUser.current = user.id;
        setSyncStatus("synced");
        schedulePush.current?.();
      } catch {
        pulledForUser.current = null; // let a later sign-in / reload retry
        setSyncStatus("error");
      }
    })();
  }, [user, setSyncStatus, setIsAdmin]);

  // 2 bis. Re-read the account's progress on demand (event `cami-repull`, sent by VscodePresence when
  //    the learner is working in VS Code): what was passed there shows up here without a reload.
  useEffect(() => {
    if (!cloudEnabled) return;
    const onRepull = async () => {
      const current = useAuthStore.getState().user;
      if (!current || readyForUser.current !== current.id) return;
      try {
        const res = await apiFetch("/api/me", { cache: "no-store" });
        if (!res.ok) return;
        const remote = (await res.json()) as RemoteData;
        if (!remote.progress || readyForUser.current !== current.id) return;
        useAppStore.setState(mergeProgress(pickProgress(useAppStore.getState()), remote.progress));
        lastPushed.current = { ...lastPushed.current, progress: null };
        schedulePush.current?.();
      } catch {
        // pas de réseau : on réessaiera au prochain signe de vie
      }
    };
    window.addEventListener("cami-repull", onRepull);
    return () => window.removeEventListener("cami-repull", onRepull);
  }, []);

  // 3. Debounced push on every subsequent change.
  useEffect(() => {
    if (!cloudEnabled) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;

    const flush = async () => {
      const currentUser = useAuthStore.getState().user;
      if (!currentUser || readyForUser.current !== currentUser.id) return;
      if (inFlight) {
        schedule();
        return;
      }

      const state = useAppStore.getState();
      const progress = pickProgress(state);
      const preferences = pickPreferences(state);
      const progressJson = JSON.stringify(progress);
      const preferencesJson = JSON.stringify(preferences);

      const body: { progress?: ProgressData; preferences?: PreferencesData } = {};
      if (progressJson !== lastPushed.current.progress) body.progress = progress;
      if (preferencesJson !== lastPushed.current.preferences) body.preferences = preferences;
      if (!body.progress && !body.preferences) return; // nothing relevant actually changed

      inFlight = true;
      setSyncStatus("syncing");
      try {
        const res = await apiFetch("/api/me", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error(`PUT /api/me → ${res.status}`);
        if (body.progress) lastPushed.current.progress = progressJson;
        if (body.preferences) lastPushed.current.preferences = preferencesJson;
        setSyncStatus("synced");
      } catch {
        setSyncStatus("error"); // retried on the next state change
      } finally {
        inFlight = false;
      }
    };

    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, 1000);
    };
    schedulePush.current = schedule;

    const unsub = useAppStore.subscribe(schedule);
    return () => {
      unsub();
      schedulePush.current = null;
      if (timer) clearTimeout(timer);
    };
  }, [setSyncStatus]);

  return null;
}
