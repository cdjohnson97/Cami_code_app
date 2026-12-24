import { APP_ORIGINS } from "./cors";

/** Au-delà, la requête est refusée avant d'être lue (/api/me accepte 1 Mo de texte, le reste bien moins). */
export const MAX_API_BYTES = 4_000_000;

const READS = ["GET", "HEAD", "OPTIONS"];

/**
 * Refus d'une requête d'API avant toute route, ou null. Une écriture demandée par la page d'un autre site est refusée
 * (le navigateur dit d'où elle vient) : elle partirait sinon avec le compte de la personne. Les applis (lib/cors.ts) et
 * VS Code, qui n'envoient pas de cookie, ne sont pas concernées.
 */
export function refusal(method: string, headers: Headers): { status: number; error: string } | null {
  if (Number(headers.get("content-length") ?? 0) > MAX_API_BYTES) return { status: 413, error: "Données trop volumineuses" };
  if (READS.includes(method)) return null;
  const origin = headers.get("origin");
  if (origin && APP_ORIGINS.includes(origin)) return null;
  const site = headers.get("sec-fetch-site");
  const foreign = site ? site !== "same-origin" && site !== "none" : !!origin && !sameHost(origin, headers);
  return foreign ? { status: 403, error: "Requête refusée : elle vient d’un autre site." } : null;
}

function sameHost(origin: string, headers: Headers): boolean {
  const host = (headers.get("x-forwarded-host") ?? headers.get("host"))?.split(",")[0].trim();
  try {
    return new URL(origin).host === host;
  } catch {
    return false; // « null » : page sans origine
  }
}
