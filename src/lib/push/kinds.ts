// Les sortes de notifications sur l'appareil, que chacun·e peut couper dans ses réglages. Partagé navigateur / serveur.

export const PUSH_KINDS = {
  devoirs: "Nouveaux devoirs et examens",
  retards: "Devoirs à rendre bientôt ou en retard",
  commentaires: "Commentaires de ton prof sur ton code",
  prive: "Messages privés",
  messages: "Discussion de la classe",
  annonces: "Annonces",
  badges: "Badges reçus",
  rendus: "Un·e élève réussit un de tes exercices",
  reponses: "Un·e élève répond à ton commentaire",
} as const;
export type PushKind = keyof typeof PUSH_KINDS;

export const STUDENT_KINDS: PushKind[] = ["devoirs", "retards", "commentaires", "prive", "messages", "annonces", "badges"];
export const TEACHER_KINDS: PushKind[] = ["prive", "messages", "retards", "rendus", "reponses"];

export type PushMessage = { title: string; body: string; /** chemin interne ouvert au clic */ url: string; /** une notification plus récente de même `tag` remplace l'ancienne */ tag: string };

/** Préférences reçues : seulement des sortes connues et des booléens, sinon null. */
export function cleanPushPrefs(v: unknown): Partial<Record<PushKind, boolean>> | null {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const e = Object.entries(v);
  return e.length && e.every(([k, x]) => Object.hasOwn(PUSH_KINDS, k) && typeof x === "boolean") ? (v as Partial<Record<PushKind, boolean>>) : null;
}

// Le serveur envoie une requête à l'adresse donnée par le navigateur : on n'accepte que les services de
// notification des navigateurs, sinon n'importe qui pourrait lui faire appeler n'importe quelle adresse.
const HOSTS = [/^fcm\.googleapis\.com$/, /^([\w-]+\.)*push\.services\.mozilla\.com$/, /^([\w-]+\.)*notify\.windows\.com$/, /^([\w-]+\.)*push\.apple\.com$/];
const B64 = /^[\w-]+$/;

export function cleanSubscription(v: unknown): { endpoint: string; p256dh: string; auth: string } | null {
  const s = v as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const { p256dh, auth } = s?.keys ?? {};
  if (typeof s?.endpoint !== "string" || s.endpoint.length > 1000 || typeof p256dh !== "string" || typeof auth !== "string") return null;
  // Clé publique P-256 (65 octets) et secret (16 octets), en base64 d'URL.
  if (!B64.test(p256dh) || p256dh.length !== 87 || !B64.test(auth) || auth.length !== 22) return null;
  try {
    const u = new URL(s.endpoint);
    if (u.protocol !== "https:" || u.port || u.username || !HOSTS.some((h) => h.test(u.hostname))) return null;
  } catch {
    return null;
  }
  return { endpoint: s.endpoint, p256dh, auth };
}

/** Fuseau horaire donné par l'appareil (« Africa/Brazzaville »), null s'il n'existe pas. */
export function cleanTz(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 64) return null;
  try {
    return new Intl.DateTimeFormat("fr", { timeZone: v }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}
