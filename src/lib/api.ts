import { pontNatif } from "./plateforme";

/**
 * Appel à l'API KyaCode depuis le parcours. Sur le web : la même adresse, avec le cookie de session (rien ne change).
 * Dans le logiciel PC / l'appli Android : le serveur distant, avec le jeton d'appareil en `Authorization: Bearer`
 * (accepté par `userIdFromRequest`). Un jeton refusé (401) est oublié : l'appli repasse en « non connecté·e »,
 * sans toucher à la progression gardée sur l'appareil. Les erreurs réseau remontent comme avec `fetch`.
 */
export async function apiFetch(chemin: string, init: RequestInit = {}): Promise<Response> {
  const pont = pontNatif();
  if (!pont) return fetch(chemin, init);
  const jeton = await pont.lireJeton();
  const headers = new Headers(init.headers);
  if (jeton) headers.set("Authorization", `Bearer ${jeton}`);
  const r = await fetch(pont.serveur.replace(/\/$/, "") + chemin, { ...init, headers, credentials: "omit" });
  // Seulement si c'est encore lui : une connexion a pu ranger un nouveau jeton pendant cet appel.
  if (r.status === 401 && jeton && (await pont.lireJeton()) === jeton) await pont.ecrireJeton(null);
  return r;
}
