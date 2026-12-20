"use client";

import { create } from "zustand";

export type AuthUser = { id: string; email: string | null; name: string | null; image: string | null };
export type SyncStatus = "idle" | "syncing" | "synced" | "error";

type AuthStore = {
  user: AuthUser | null;
  isAdmin: boolean;
  /** Rôle relu sur /api/me au pull (null tant qu'il n'est pas connu). */
  role: "student" | "teacher" | "admin" | null;
  setRole: (r: "student" | "teacher" | "admin" | null) => void;
  authLoading: boolean;
  /** Le serveur n'a pas répondu (pas de vrai réseau, serveur endormi) : on ne sait pas qui est là, on ne bloque rien. */
  unreachable: boolean;
  /** Quelqu'un était connecté sur cet appareil la dernière fois : ses chapitres s'ouvrent sans attendre le serveur. */
  knownAccount: boolean;
  syncStatus: SyncStatus;
  setUser: (u: AuthUser | null) => void;
  setIsAdmin: (v: boolean) => void;
  setAuthLoading: (v: boolean) => void;
  setUnreachable: (v: boolean) => void;
  setSyncStatus: (s: SyncStatus) => void;
};

const KNOWN_KEY = "cami_known_account";
function readKnown(): boolean {
  try {
    return localStorage.getItem(KNOWN_KEY) === "1";
  } catch {
    return false; // serveur, ou stockage refusé
  }
}
function writeKnown(v: boolean) {
  try {
    if (v) localStorage.setItem(KNOWN_KEY, "1");
    else localStorage.removeItem(KNOWN_KEY);
  } catch {}
}

// Deliberately NOT persisted: the Auth.js session lives in its own HTTP-only cookie, this store
// just mirrors "who's signed in right now" for the UI (Réglages, admin link, sync indicator).
// Only `knownAccount` (a yes/no, no personal data) stays on the device. `setUser(null)` = the server said
// "nobody", or a sign-out; never call it for a network failure (that is `setUnreachable`).
export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  isAdmin: false,
  role: null,
  setRole: (role) => set({ role }),
  authLoading: true,
  unreachable: false,
  knownAccount: readKnown(),
  syncStatus: "idle",
  setUser: (user) => {
    writeKnown(!!user);
    set({ user, knownAccount: !!user, unreachable: false });
  },
  setUnreachable: (unreachable) => set({ unreachable }),
  setIsAdmin: (isAdmin) => set({ isAdmin }),
  setAuthLoading: (authLoading) => set({ authLoading }),
  setSyncStatus: (syncStatus) => set({ syncStatus }),
}));
