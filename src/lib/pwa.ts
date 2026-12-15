import { estAppli } from "./plateforme";
import { useSyncExternalStore } from "react";

// Browser-side PWA plumbing: service worker registration and install state. The install event
// itself is captured by an inline script in app/layout.tsx (it can fire before this code loads).

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __camiInstallPrompt?: InstallPromptEvent | null;
  }
  interface Navigator {
    standalone?: boolean; // iOS Safari, when launched from the home screen
  }
}

/** Production only: in `next dev` a worker would cache files that change on every edit. */
export function registerServiceWorker() {
  if (!updatesSupported()) return;
  navigator.serviceWorker
    .register("/sw.js", { scope: "/", updateViaCache: "none" })
    .then(async (registration) => {
      watchForUpdates(registration);
      const ready = await navigator.serviceWorker.ready;
      // Hand over what this page already downloaded before the worker existed (the lazily
      // loaded app chunk, fonts…) so the very first visit is enough to work offline.
      const urls = performance
        .getEntriesByType("resource")
        .map((entry) => entry.name)
        .filter((u) => u.startsWith(`${location.origin}/_next/static/`));
      ready.active?.postMessage({ type: "CACHE_URLS", urls });
    })
    .catch((err) => {
      // No worker (private mode, unsupported…): the app still works online.
      console.warn("KyaCode : service worker non enregistré —", err);
    });
}

// ---------------------------------------------------------------------------------------------
// Mises à jour. Chaque déploiement livre un nouveau service worker, qui s'installe en arrière-plan
// puis attend (voir app/sw.js). Dès le lancement, puis au retour dans l'app et toutes les 30 min,
// on demande au navigateur s'il y a du nouveau ; si oui, `UpdatePrompt` propose « Mettre à jour »
// (le worker prend la main, la page se recharge — la progression est dans localStorage, rien ne se
// perd). « Plus tard » : la nouvelle version démarrera d'elle-même à la prochaine ouverture.
// ---------------------------------------------------------------------------------------------

/** The version of the page on screen (its build date, set in next.config.ts). */
export const APP_VERSION = process.env.CAMI_BUILD_TIME ?? "";

export type UpdateStatus = "idle" | "checking" | "current" | "available" | "applying" | "offline";
export type UpdateState = { status: UpdateStatus; /** build date of the waiting version */ version: string | null };

const NO_UPDATE: UpdateState = { status: "idle", version: null };
let updateState: UpdateState = NO_UPDATE;
let registrationRef: ServiceWorkerRegistration | null = null;
let lastCheck = 0;
const CHECK_EVERY_MS = 30 * 60 * 1000;

export function updatesSupported(): boolean {
  // Pas de service worker dans le logiciel PC / l'appli Android : elles embarquent déjà le parcours et ont leurs propres mises à jour.
  return process.env.NODE_ENV === "production" && typeof navigator !== "undefined" && "serviceWorker" in navigator && !estAppli();
}

function setUpdateState(next: UpdateState) {
  updateState = next;
  window.dispatchEvent(new Event("cami-update-change"));
}

// En développement (pas de service worker) : `__camiPreviewUpdate()` dans la console fait venir
// Mishka comme si une nouvelle version attendait, pour tester l'annonce.
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
  (window as unknown as { __camiPreviewUpdate?: () => void }).__camiPreviewUpdate = () => setUpdateState({ status: "available", version: APP_VERSION || null });
}

/** Asks a worker which build it is (null if it doesn't answer: an older worker). */
function versionOf(worker: ServiceWorker): Promise<string | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => resolve(null), 1500);
    channel.port1.onmessage = (e) => {
      window.clearTimeout(timer);
      resolve(typeof e.data === "string" ? e.data : null);
    };
    worker.postMessage({ type: "VERSION" }, [channel.port2]);
  });
}

/** A new worker is waiting. Same build as the page (it was loaded fresh from the network)? It just
 *  takes over, silently. Otherwise the learner is asked. */
async function onWaiting(registration: ServiceWorkerRegistration) {
  const waiting = registration.waiting;
  if (!waiting || !navigator.serviceWorker.controller) return;
  const version = await versionOf(waiting);
  if (version && version === APP_VERSION) {
    waiting.postMessage({ type: "SKIP_WAITING" });
    if (updateState.status === "checking") setUpdateState({ status: "current", version: null });
    return;
  }
  setUpdateState({ status: "available", version });
}

/** Resolves once the worker being installed (if any) is installed — or gave up. */
function installed(registration: ServiceWorkerRegistration): Promise<void> {
  const worker = registration.installing;
  if (!worker) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = window.setTimeout(resolve, 30_000);
    worker.addEventListener("statechange", () => {
      if (worker.state === "installed" || worker.state === "redundant" || worker.state === "activated") {
        window.clearTimeout(timer);
        resolve();
      }
    });
  });
}

function watchForUpdates(registration: ServiceWorkerRegistration) {
  registrationRef = registration;
  registration.addEventListener("updatefound", () => {
    void installed(registration).then(() => onWaiting(registration));
  });
  // already waiting when the app starts (found during an earlier visit)
  void onWaiting(registration);
  // at launch, then when the learner comes back to the app (a phone app is often only resumed,
  // never reloaded), and now and then while it stays open
  void checkForUpdate({ quiet: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - lastCheck > 10 * 60 * 1000) void checkForUpdate({ quiet: true });
  });
  window.setInterval(() => void checkForUpdate({ quiet: true }), CHECK_EVERY_MS);
}

/** Looks for a new version now. `quiet`: in the background (no « Recherche… » shown). */
export async function checkForUpdate({ quiet = false } = {}): Promise<UpdateStatus> {
  const registration = registrationRef;
  if (!registration) return "idle";
  if (updateState.status === "available" || updateState.status === "applying") return updateState.status;
  if (!navigator.onLine) {
    if (!quiet) setUpdateState({ status: "offline", version: null });
    return "offline";
  }
  lastCheck = Date.now();
  if (!quiet) setUpdateState({ status: "checking", version: null });
  try {
    await registration.update();
    await installed(registration);
    await onWaiting(registration);
  } catch {
    if (!quiet) setUpdateState({ status: "offline", version: null });
    return "offline";
  }
  const status = updateState.status;
  if (status === "checking") setUpdateState({ status: "current", version: null });
  return updateState.status;
}

/** « Mettre à jour » : the waiting version takes over, then the page reloads on it. */
export function applyUpdate() {
  const waiting = registrationRef?.waiting;
  setUpdateState({ ...updateState, status: "applying" });
  if (!waiting) {
    window.location.reload();
    return;
  }
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  });
  waiting.postMessage({ type: "SKIP_WAITING" });
  // (a worker that never answers: reload anyway after a while)
  window.setTimeout(() => {
    if (!reloaded) window.location.reload();
  }, 6000);
}

function subscribeUpdate(onChange: () => void) {
  window.addEventListener("cami-update-change", onChange);
  return () => window.removeEventListener("cami-update-change", onChange);
}

export function useUpdateState(): UpdateState {
  return useSyncExternalStore(subscribeUpdate, () => updateState, () => NO_UPDATE);
}

/** « 10 décembre 2026 à 20:31 » — for a build date. */
export function formatVersion(version: string | null): string {
  if (!version) return "";
  const d = new Date(version);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("fr-FR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export type InstallState = {
  /** Running as the installed app (home screen / standalone window). */
  installed: boolean;
  /** The browser offered installation and we can show its dialog (Chrome, Edge, Android…). */
  canPrompt: boolean;
  /** iPhone / iPad: no install dialog, only Share → "Sur l'écran d'accueil". */
  ios: boolean;
};

const SERVER_STATE: InstallState = { installed: false, canPrompt: false, ios: false };
let snapshot: InstallState = SERVER_STATE;

function getSnapshot(): InstallState {
  const ua = navigator.userAgent;
  const next: InstallState = {
    installed: matchMedia("(display-mode: standalone)").matches || navigator.standalone === true,
    canPrompt: !!window.__camiInstallPrompt,
    ios: /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1),
  };
  // Same object while nothing changed — useSyncExternalStore compares by reference.
  if (next.installed !== snapshot.installed || next.canPrompt !== snapshot.canPrompt || next.ios !== snapshot.ios) {
    snapshot = next;
  }
  return snapshot;
}

function subscribe(onChange: () => void) {
  const standalone = matchMedia("(display-mode: standalone)");
  window.addEventListener("cami-pwa-change", onChange);
  standalone.addEventListener("change", onChange);
  return () => {
    window.removeEventListener("cami-pwa-change", onChange);
    standalone.removeEventListener("change", onChange);
  };
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(subscribe, getSnapshot, () => SERVER_STATE);
}

/** Shows the browser's install dialog. Resolves to true if the learner accepted. */
export async function promptInstall(): Promise<boolean> {
  const event = window.__camiInstallPrompt;
  if (!event) return false;
  await event.prompt();
  const { outcome } = await event.userChoice;
  window.__camiInstallPrompt = null; // usable once
  window.dispatchEvent(new Event("cami-pwa-change"));
  return outcome === "accepted";
}
