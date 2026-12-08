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

/** Adresse IP du client derrière un proxy (Cloud Run, Render, Fly…), ou "unknown". */
export function clientIp(request: Request | undefined): string {
  const fwd = request?.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request?.headers.get("x-real-ip")?.trim() || "unknown";
}
