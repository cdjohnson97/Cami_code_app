import { useSyncExternalStore } from "react";
import { cloudEnabled } from "./cloud/config";
import { chapterNeedsAccount } from "./progress";
import { useAuthStore } from "@/store/useAuthStore";

// "Sign in to go past the first chapter." Only when accounts exist (backend configured) and the
// device is online: offline there is no way to sign in, and a learner who installed the app
// must still be able to work on the train. `navigator.onLine` is not enough (a Wi-Fi without internet, no
// more data, a sleeping server all say "online"): a server that doesn't answer (`unreachable`) counts as offline.

export type GateInput = { enabled: boolean; online: boolean; signedIn: boolean; loading: boolean; unreachable: boolean; known: boolean };

/** "open": show the content; "checking": wait a moment (a few seconds at most); "wall": ask to sign in. */
export function gateState(g: GateInput): "open" | "checking" | "wall" {
  if (!g.enabled || !g.online || g.signedIn || g.unreachable) return "open";
  if (!g.loading) return "wall";
  return g.known ? "open" : "checking";
}

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function useLoginGate() {
  const signedIn = useAuthStore((s) => !!s.user);
  const loading = useAuthStore((s) => s.authLoading);
  const unreachable = useAuthStore((s) => s.unreachable);
  const known = useAuthStore((s) => s.knownAccount);
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const state = gateState({ enabled: cloudEnabled, online, signedIn, loading, unreachable, known });
  return {
    /** KyaCode Pro (adresses à part) : personne n'est connecté, et on pourrait l'être. null = pas encore su. */
    signedOut: state === "checking" ? null : state === "wall",
    /** Session still being checked: don't flash the content nor the sign-in wall yet. */
    checking: (chapterId: string) => state === "checking" && chapterNeedsAccount(chapterId),
    /** This chapter needs an account the learner hasn't signed in with. */
    mustSignIn: (chapterId: string) => state === "wall" && chapterNeedsAccount(chapterId),
  };
}
