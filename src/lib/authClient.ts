import { apiFetch } from "./api";
import { pontNatif } from "./plateforme";
import type { AuthUser } from "@/store/useAuthStore";

// Connexion du parcours, sur le web comme dans les applis. Le web garde Auth.js (cookie de session). Les applis
// (logiciel PC, Android) ouvrent la connexion habituelle dans le vrai navigateur (/app-connexion), qui les rappelle
// par kyacode://auth?code=… ; le code est échangé contre un jeton d'appareil de 90 jours (POST /api/app/jeton).
// `next-auth/react` est importé à la demande : le parcours embarqué dans une appli n'en a pas besoin.

export const RETOUR_APPLI = "kyacode://auth";

/** Au-delà, le serveur est considéré comme injoignable : rien dans l'app ne doit l'attendre plus longtemps. */
export const SESSION_TIMEOUT_MS = 6000;

/**
 * Qui est connecté·e : la session du site, ou le compte du jeton d'appareil. `null` = personne, dit par le serveur (ou
 * pas de jeton). Pas de réponse (réseau coupé ou trop lent, serveur en panne) = une erreur, jamais `null` : sinon un·e
 * élève hors ligne passait pour déconnecté·e. `getSession` d'Auth.js fait cette confusion et n'a pas de limite de temps.
 */
export async function sessionActuelle(timeoutMs = SESSION_TIMEOUT_MS): Promise<AuthUser | null> {
  const pont = pontNatif();
  if (pont && !(await pont.lireJeton())) return null;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    const r = await apiFetch(pont ? "/api/me" : "/api/auth/session", { cache: "no-store", signal: abort.signal });
    if (pont && r.status === 401) return null; // jeton refusé, oublié par apiFetch
    if (!r.ok) throw new Error(`session → ${r.status}`);
    const body = (await r.json()) as { user?: Partial<AuthUser> } & Partial<AuthUser> | null;
    const u = pont ? body : body?.user;
    return u?.id ? { id: u.id, email: u.email ?? null, name: u.name ?? null, image: pont ? null : (u.image ?? null) } : null;
  } finally {
    clearTimeout(timer);
  }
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
