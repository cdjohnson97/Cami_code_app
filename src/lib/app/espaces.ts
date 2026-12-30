// Les espaces (classe, prof, admin) sont des pages du site. Dans l'appli Android, ils s'affichent par-dessus le parcours
// embarqué (EspacePlugin.java) ; electron/main.cjs suit les mêmes règles pour le logiciel PC.

import { routeFromPath } from "@/lib/routes";

const ESPACES = /^\/(eleve|enseignant|admin|rejoindre|accueil)(\/|$)/;

/** `chemin` si c'est une page d'espace de notre site, sinon null. */
export function cheminEspace(chemin: string | null | undefined): string | null {
  if (!chemin || !/^\/[^/\\]/.test(chemin)) return null;
  const u = new URL(chemin, "https://site.test");
  return u.origin === "https://site.test" && ESPACES.test(u.pathname) ? u.pathname + u.search + u.hash : null;
}

export type Destination =
  | { ou: "espace" | "parcours"; chemin: string }
  | { ou: "connexion" | "deconnexion" | "rien" }
  | { ou: "navigateur"; url: string };

/** Où ouvrir une adresse demandée dans l'appli. */
export function destination(adresse: string, serveur: string): Destination {
  let u: URL;
  try {
    u = new URL(adresse, serveur);
  } catch {
    return { ou: "rien" };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ou: "rien" };
  if (u.origin !== new URL(serveur).origin) return { ou: "navigateur", url: u.href };
  const chemin = u.pathname + u.search + u.hash;
  if (ESPACES.test(u.pathname)) return { ou: "espace", chemin };
  if (u.pathname === "/login") return { ou: "connexion" };
  if (u.pathname === "/au-revoir") return { ou: "deconnexion" };
  if (routeFromPath(u.pathname)) return { ou: "parcours", chemin };
  return { ou: "navigateur", url: u.href };
}
