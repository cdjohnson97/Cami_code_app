import { useSyncExternalStore } from "react";
import { routeFromPath } from "@/lib/routes";
import { pontNatif } from "@/lib/plateforme";
import { ouvrirPageConnexion } from "@/lib/authClient";

// Remplace `next/navigation` dans le parcours embarqué (logiciel PC, Android). Le parcours navigue déjà avec
// `history.pushState` (lib/routes.ts) ; ici on prévient React quand l'adresse change.

const EVT = "kyacode-nav";
let patched = false;
function patchHistory() {
  if (patched || typeof window === "undefined") return;
  patched = true;
  for (const m of ["pushState", "replaceState"] as const) {
    const orig = history[m].bind(history);
    history[m] = (...args: Parameters<History["pushState"]>) => {
      orig(...args);
      queueMicrotask(() => window.dispatchEvent(new Event(EVT)));
    };
  }
}
patchHistory();

function subscribe(cb: () => void) {
  window.addEventListener("popstate", cb);
  window.addEventListener(EVT, cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener(EVT, cb);
  };
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, () => location.pathname, () => "/");
}

/** Une page du parcours reste dans l'appli ; tout le reste (espace classe, connexion…) s'ouvre sur le site. */
export function navigate(href: string, replace = false) {
  const pont = pontNatif();
  const url = new URL(href, location.href);
  if (url.origin === location.origin && routeFromPath(url.pathname)) {
    history[replace ? "replaceState" : "pushState"](null, "", url.pathname + url.search + url.hash);
    return;
  }
  const externe = url.origin === location.origin ? pont?.serveur.replace(/\/$/, "") + url.pathname + url.search + url.hash : url.href;
  // La connexion doit revenir dans l'appli (voir ouvrirPageConnexion), pas rester sur le site.
  if (pont && url.origin === location.origin && url.pathname === "/login") void ouvrirPageConnexion();
  else if (pont) void pont.ouvrirExterne(externe);
  else location.href = externe;
}

export function useRouter() {
  return {
    push: (href: string) => navigate(href),
    replace: (href: string) => navigate(href, true),
    back: () => history.back(),
    forward: () => history.forward(),
    refresh: () => undefined,
    prefetch: () => undefined,
  };
}

export function useSearchParams() {
  return new URLSearchParams(location.search);
}
