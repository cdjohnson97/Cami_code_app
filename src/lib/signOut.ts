"use client";

import { apiFetch } from "@/lib/api";
import { deconnexion } from "./authClient";
import { disablePush } from "./push/client";
import { dansEspaceAppli, estAppli } from "./plateforme";
import { pickPreferences, pickProgress } from "@/lib/cloud/shape";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";

/**
 * Signing out wipes this device's progress (on a shared computer, the next learner must not
 * inherit it — sign-in MERGES local progress into the account). So first make sure the latest
 * state is saved on the account: the regular sync is debounced and may be a second behind.
 *
 * Returns false when the save failed (offline, server error): the caller can then offer a
 * forced sign-out instead of silently losing unsynced work.
 */
export async function signOutSafely({ force = false, staffRole }: { force?: boolean; staffRole?: "teacher" | "admin" } = {}): Promise<boolean> {
  // Dans l'espace d'une appli, la progression est dans le parcours, qui l'enregistre juste après : ici elle est vide.
  if (!force && !dansEspaceAppli()) {
    const state = useAppStore.getState();
    const saved = await apiFetch("/api/me", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ progress: pickProgress(state), preferences: pickPreferences(state) }),
    }).then((r) => r.ok, () => false);
    if (!saved) return false;
  }

  // Order matters: forget the user FIRST, so CloudSync's debounced push (which only runs for
  // a signed-in user) can't send the wiped, empty state to the account during the redirect.
  const name = useAppStore.getState().name;
  try {
    if (name) sessionStorage.setItem("cami_bye_name", name);
    // Prof ou admin : une page « Au revoir » à eux (pas de conseil de révision ni de « continuer sans compte »).
    const role = staffRole ?? (useAppStore.getState().espace === "pro" ? "pro" : useAuthStore.getState().role);
    if (role === "teacher" || role === "admin" || role === "pro") sessionStorage.setItem("cami_bye_role", role);
    else sessionStorage.removeItem("cami_bye_role");
  } catch {}
  // Un voile couvre tout de suite la page : sinon, pendant la déconnexion (aller-retour serveur), l'appli
  // vidée se redessinait et l'accueil apparaissait un instant avant « Au revoir ».
  coverPage();
  useAuthStore.getState().setUser(null);
  useAppStore.getState().resetProgress();
  // Pas de fenêtre « Comment tu t'appelles ? » après une déconnexion (demande de l'utilisateur) : le
  // prénom est redemandé par le profil de la prochaine connexion. On part sur la page « Au revoir ».
  useAppStore.getState().markNameAsked();
  // Sans redirection par Auth.js (elle passait par « / ») : on remplace la page nous-mêmes.
  await disablePush(); // avant : il faut encore être connecté·e pour désinscrire l'appareil
  await deconnexion().catch(() => {});
  // La page « Au revoir » est une page du site ; le parcours embarqué dans une appli revient à l'accueil.
  window.location.replace(estAppli() ? "/" : "/au-revoir");
  return true;
}

function coverPage() {
  if (document.getElementById("cami-leaving")) return;
  const el = document.createElement("div");
  el.id = "cami-leaving";
  el.setAttribute("role", "status");
  el.setAttribute("aria-label", "Déconnexion en cours");
  el.style.cssText =
    "position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:14px;background:var(--bg);color:var(--ink-soft);font:600 15px system-ui,sans-serif;";
  el.innerHTML =
    '<div style="width:42px;height:42px;border-radius:999px;border:3px solid var(--line);border-top-color:var(--accent);animation:cami-spin .8s linear infinite"></div><span>À très bientôt…</span><style>@keyframes cami-spin{to{transform:rotate(360deg)}}</style>';
  document.body.appendChild(el);
}
