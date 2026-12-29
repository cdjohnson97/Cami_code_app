import { pontNatif } from "./plateforme";

/** Évènement : le serveur ne reconnaît plus ce compte (connexion expirée). CloudSync repasse en « non connecté·e ». */
export const SESSION_PERDUE = "cami-session-perdue";

/**
 * Appel à l'API KyaCode depuis le parcours. Sur le web : la même adresse, avec le cookie de session (rien ne change).
 * Dans le logiciel PC / l'appli Android : le serveur distant, avec le jeton d'appareil en `Authorization: Bearer`
 * (accepté par `userIdFromRequest`). Seul `/api/me` dit si le compte est encore valable : son refus (401) fait oublier
 * le jeton et prévient l'app (`SESSION_PERDUE`), sans toucher à la progression gardée sur l'appareil. Un 401 venu d'une
 * autre adresse ne coupe rien : une seule route qui ne connaissait pas les jetons déconnectait l'appli en silence. Les erreurs réseau remontent comme avec `fetch`.
 */
export async function apiFetch(chemin: string, init: RequestInit = {}): Promise<Response> {
  const pont = pontNatif();
  const compte = chemin === "/api/me";
  const prevenir = () => window.dispatchEvent?.(new Event(SESSION_PERDUE));
  if (!pont) {
    const r = await fetch(chemin, init);
    if (compte && r.status === 401) prevenir();
    return r;
  }
  const jeton = await pont.lireJeton();
  const headers = new Headers(init.headers);
  if (jeton) headers.set("Authorization", `Bearer ${jeton}`);
  const r = await fetch(pont.serveur.replace(/\/$/, "") + chemin, { ...init, headers, credentials: "omit" });
  // Seulement si c'est encore lui : une connexion a pu ranger un nouveau jeton pendant cet appel.
  if (compte && r.status === 401 && (await pont.lireJeton()) === jeton) {
    if (jeton) await pont.ecrireJeton(null);
    prevenir();
  }
  return r;
}
