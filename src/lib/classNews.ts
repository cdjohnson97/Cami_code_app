// Ce qui est nouveau pour un·e élève dans sa classe (devoirs, annonces, badges reçus, messages), et les
// règles d'un message de la discussion de classe. Pur : partagé par les routes et testé.

export const MESSAGE_MAX = 1000;

/** Les éléments arrivés après la dernière visite (`seen` absent = tout est nouveau). */
export function unseen<T extends { createdAt: Date }>(items: T[], seen: Date | undefined): T[] {
  return seen ? items.filter((x) => x.createdAt.getTime() > seen.getTime()) : items;
}

export type NewsCounts = { devoirs: number; annonces: number; badges: number; messages: number };
export const newsCount = (c: NewsCounts) => c.devoirs + c.annonces + c.badges + c.messages;

export function cleanMessage(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t && t.length <= MESSAGE_MAX ? t : null;
}

/** Clés de `users.seen` (dernière visite de chaque rubrique). */
export const SEEN_KEYS = ["devoirs", "annonces", "badges"] as const;
export const chatKey = (classId: string) => `chat:${classId}`;
