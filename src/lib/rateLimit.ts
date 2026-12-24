// Limiteur de débit en mémoire (fenêtre glissante), pour freiner le test de mots de passe en
// rafale et l'énumération d'adresses email. Volontairement simple : la mémoire est propre à
// chaque instance du serveur et se vide au redémarrage. Sur Cloud Run avec plusieurs instances,
// la limite réelle est donc multipliée par le nombre d'instances — ça reste un frein efficace
// contre un script naïf, pas une protection absolue. Pour mieux, il faudrait un stockage
// partagé (collection MongoDB avec index TTL, ou Redis).

type Bucket = { hits: number[] };

const buckets: Map<string, Bucket> =
  ((globalThis as { __camiRateLimit?: Map<string, Bucket> }).__camiRateLimit ??= new Map());

let lastSweep = 0;

/** Supprime de temps en temps les entrées expirées pour que la Map ne grossisse pas sans fin. */
function sweep(now: number, windowMs: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, b] of buckets) {
    if (!b.hits.length || now - b.hits[b.hits.length - 1] > windowMs) buckets.delete(key);
  }
}

/**
 * Enregistre une tentative pour `key` et indique si elle est autorisée.
 * `limit` tentatives au plus par fenêtre de `windowMs` millisecondes.
 */
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  sweep(now, windowMs);
  const b = buckets.get(key) ?? { hits: [] };
  b.hits = b.hits.filter((t) => now - t < windowMs);
  if (b.hits.length >= limit) {
    buckets.set(key, b);
    return false;
  }
  b.hits.push(now);
  buckets.set(key, b);
  return true;
}

/** Reprend la dernière tentative : une connexion réussie ne doit pas compter (toute une école partage une adresse). */
export function refund(key: string) {
  buckets.get(key)?.hits.pop();
}

/**
 * Adresse IP du client, ou "unknown". N'importe qui peut écrire un faux `x-forwarded-for` : on lit donc ce que pose
 * l'hébergeur lui-même. Render passe par Cloudflare (`cf-connecting-ip`), Railway écrit `x-real-ip` ; ailleurs (Cloud
 * Run…), la DERNIÈRE adresse de la liste est celle ajoutée par le proxy le plus proche.
 */
export function clientIp(request: Request | undefined): string {
  const get = (name: string) => request?.headers.get(name)?.trim();
  const list = (get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const host = process.env.RENDER ? get("cf-connecting-ip") || list[0] : process.env.RAILWAY_ENVIRONMENT_ID ? get("x-real-ip") : null;
  return host || list.at(-1) || get("x-real-ip") || "unknown";
}
