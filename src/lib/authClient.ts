import { apiFetch } from "./api";
import { pontNatif } from "./plateforme";
import type { AuthUser } from "@/store/useAuthStore";

// Connexion du parcours, sur le web comme dans les applis. Le web garde Auth.js (cookie de session). Les applis
// (logiciel PC, Android) ouvrent la connexion habituelle dans le vrai navigateur (/app-connexion), qui les rappelle
// par kyacode://auth?code=… ; le code est échangé contre un jeton d'appareil de 90 jours (POST /api/app/jeton).
// `next-auth/react` est importé à la demande : le parcours embarqué dans une appli n'en a pas besoin.

export const RETOUR_APPLI = "kyacode://auth";

/** Qui est connecté·e : la session du site, ou le compte du jeton d'appareil (null hors-ligne ou sans jeton). */
export async function sessionActuelle(): Promise<AuthUser | null> {
  const pont = pontNatif();
  if (!pont) {
    const { getSession } = await import("next-auth/react");
    const u = (await getSession())?.user;
    return u?.id ? { id: u.id, email: u.email ?? null, name: u.name ?? null, image: u.image ?? null } : null;
  }
  if (!(await pont.lireJeton())) return null;
  const r = await apiFetch("/api/me", { cache: "no-store" });
  if (!r.ok) return null;
  const me = (await r.json()) as { id?: string; name?: string | null; email?: string | null };
  return me.id ? { id: me.id, email: me.email ?? null, name: me.name ?? null, image: null } : null;
}

/** Ouvre la connexion. Sur le web, `retour` est la page où revenir (la page actuelle par défaut). */
export async function ouvrirConnexion(retour?: string): Promise<void> {
  const pont = pontNatif();
  if (!pont) {
    const { signIn } = await import("next-auth/react");
    await signIn("google", { redirectTo: retour ?? window.location.pathname });
    return;
  }
  await pont.ouvrirExterne(`${pont.serveur.replace(/\/$/, "")}/app-connexion?retour=${encodeURIComponent(RETOUR_APPLI)}`);
}

/**
 * Page de connexion complète (email ou Google). Dans une appli, elle passe elle aussi par /app-connexion : ouvrir
 * `/login` tout court connectait l'élève sur le site, dans le navigateur, sans jamais revenir à l'appli.
 */
export async function ouvrirPageConnexion(retour?: string): Promise<void> {
  if (pontNatif()) return ouvrirConnexion();
  window.location.assign(retour ? `/login?callbackUrl=${encodeURIComponent(retour)}` : "/login");
}

// Un code ne sert qu'une fois, mais l'appli peut nous le redonner après le rechargement qui suit la connexion
// (Android garde le lien de lancement) : on retient le dernier code envoyé.
const CLE_CODE = "cami_code_connexion";
let dernierCode: string | null = null;
function dejaEnvoye(code: string): boolean {
  let garde: string | null = null;
  try {
    garde = sessionStorage.getItem(CLE_CODE);
    sessionStorage.setItem(CLE_CODE, code);
  } catch {}
  const deja = code === dernierCode || code === garde;
  dernierCode = code;
  return deja;
}

/**
 * Appli : échange le code reçu contre un jeton d'appareil, rangé par l'appli. `false` = échec à dire à l'élève,
 * `null` = rien à faire (code déjà envoyé). Surtout pas par `apiFetch` : un code périmé répond 401, ce qui
 * effaçait le jeton qu'on venait de ranger.
 */
export async function terminerConnexion(code: string): Promise<boolean | null> {
  const pont = pontNatif();
  if (!pont || !code || dejaEnvoye(code)) return null;
  const r = await fetch(`${pont.serveur.replace(/\/$/, "")}/api/app/jeton`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
    credentials: "omit",
  }).catch(() => null);
  if (!r?.ok) return false;
  const { token } = (await r.json()) as { token?: string };
  if (!token) return false;
  await pont.ecrireJeton(token);
  return (await pont.lireJeton()) === token;
}

export async function deconnexion(): Promise<void> {
  const pont = pontNatif();
  if (pont) return pont.ecrireJeton(null);
  const { signOut } = await import("next-auth/react");
  await signOut({ redirect: false });
}
