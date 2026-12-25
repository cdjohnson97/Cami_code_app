// Ce que le relais Internet du vrai Linux (/api/atelier) accepte de transporter. C'est NOTRE serveur qui parle à ces sites :
// une liste courte, en lecture, pour qu'il ne serve jamais à attaquer quelqu'un ni à contourner le filtre d'une école.

/** Les sites ouverts. « .exemple.org » accepte aussi tout ce qui se termine ainsi. Chaque ajout doit servir à apprendre. */
export const SITES = [
  "github.com", "api.github.com", "codeload.github.com", ".githubusercontent.com",
  "gitlab.com", "codeberg.org",
  "dl-cdn.alpinelinux.org",
  "example.com", "www.example.com",
  ".wikipedia.org", "docs.python.org",
];
export const MAX_FILE = 40_000_000;
export const MAX_DAY = 250_000_000;
export const MAX_SENT = 1_000_000;

const open = (host: string) => SITES.some((s) => (s.startsWith(".") ? host.endsWith(s) : host === s));

/** L'adresse à demander (toujours en https), ou la raison du refus, écrite pour l'élève. */
export function relayTarget(raw: string | null, method: string): { url: URL } | { error: string } {
  let url: URL;
  try {
    url = new URL(raw ?? "");
  } catch {
    return { error: "Adresse illisible." };
  }
  if (!["http:", "https:"].includes(url.protocol) || url.port || url.username || url.password) return { error: "Le relais ne va que sur des adresses simples, comme https://github.com/..." };
  url.protocol = "https:";
  if (!open(url.hostname)) return { error: `Le relais de KyaCode n'ouvre pas ${url.hostname}. Sites ouverts : ${SITES.map((s) => s.replace(/^\./, "")).join(", ")}.` };
  const push = url.pathname.endsWith("/git-receive-pack") || url.searchParams.get("service") === "git-receive-pack";
  if (push) return { error: "git push est coupé ici : le relais sert seulement à lire. Entraîne-toi à pousser dans les missions Git." };
  // La seule écriture permise : la question que pose « git clone » pour savoir quoi télécharger.
  if (method !== "GET" && method !== "HEAD" && !(method === "POST" && url.pathname.endsWith("/git-upload-pack"))) return { error: "Le relais sert seulement à lire et à télécharger." };
  return { url };
}

/** Les seuls en-têtes transmis : jamais de cookie, de mot de passe ni de jeton. */
export function relayHeaders(from: Headers): Headers {
  const to = new Headers({ "user-agent": "KyaCode-atelier", "accept-encoding": "identity" });
  for (const name of ["accept", "content-type", "content-encoding", "git-protocol", "range"]) {
    const value = from.get(name);
    if (value) to.set(name, value);
  }
  return to;
}

const DAY = 86_400_000;
const used: Map<string, { since: number; bytes: number }> = new Map();

/** Compte les octets d'un compte sur 24 h, en mémoire de ce serveur. Faux quand le volume du jour est dépassé. */
export function spend(user: string, bytes: number, now = Date.now()): boolean {
  if (used.size > 5000) for (const [k, v] of used) if (now - v.since > DAY) used.delete(k);
  let u = used.get(user);
  if (!u || now - u.since > DAY) used.set(user, (u = { since: now, bytes: 0 }));
  u.bytes += bytes;
  return u.bytes <= MAX_DAY;
}
