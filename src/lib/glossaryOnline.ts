// La recherche en ligne du glossaire : Vikidia (l'encyclopédie des 8-13 ans), puis Wikipédia, par leur API officielle. Côté serveur seulement.
// On préfère ne rien trouver que montrer autre chose : l'article doit porter le mot cherché, et parler d'informatique.
import { fold } from "./glossary";

export type OnlineAnswer = { title: string; text: string; url: string; source: "Vikidia" | "Wikipédia" };
export type Page = { index: number; title: string; extract?: string; fullurl?: string; categories?: { title: string }[]; direct?: boolean };

const SITES = [
  { source: "Vikidia", host: "fr.vikidia.org" },
  { source: "Wikipédia", host: "fr.wikipedia.org" },
] as const;

/** Un mot ou une courte expression : pas de phrase, pas d'adresse email. Sinon null. */
export function cleanQuery(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const q = raw.normalize("NFC").replace(/’/g, "'").replace(/\s+/g, " ").trim();
  return q.length >= 2 && q.length <= 40 && q.split(" ").length <= 4 && /^[\p{L}\d][\p{L}\d .+#'/-]*$/u.test(q) && !/\d{5}/.test(q) ? q : null;
}

const COMPUTING = /informati|logiciel|programm|algorithm|ordinateur|internet|\bweb\b|numerique|reseau|chiffrement|cryptograph|systeme d'exploitation|base de donnees|microprocesseur|jeu video/;
const UNFIT = /porno|sexe|sexu|erotis/;
const same = (s: string) => fold(s).replace(/[\s'-]+/g, "").replace(/s$/, "");
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** Deux phrases au plus, sans la prononciation. */
export function shorten(extract: string): string {
  const t = extract.replace(/\([^()]*(?:prononc|API|\/)[^()]*\)|\[[^\]]*\]/g, "").replace(/\s+/g, " ").replace(/ ([.,])/g, "$1").trim();
  const out = t.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý])/).slice(0, 2).join(" ");
  return out.length <= 420 ? out : `${out.slice(0, 400).replace(/\s+\S*$/, "")}…`;
}

/** « Pour les virus informatiques, voir… » : un renvoi en tête d'article, qui ne parle pas du sujet. */
const body = (p: Page) => (p.extract ?? "").replace(/^\s*(?:Pour|Ne pas confondre|Cet article|Voir)\b[^\n]*?(?:voir|avec|homonym|article)[^\n.]*[.\n]\s*/i, "");
const bare = (title: string) => same(title.replace(/\([^)]*\)/g, "").replace(/ informatique$/, ""));

/** La page qui répond vraiment au mot cherché, ou null. `direct` : trouvée par son nom exact ou une redirection de l'encyclopédie. */
export function pickPage(pages: Page[], q: string): Page | null {
  const word = escaped(fold(q));
  // « (cookie en anglais) », « ou bogue », « appelé aussi … » : le mot seul, pas le début d'une autre expression
  const synonym = new RegExp(`(?:\\((?:[^)]*[^\\p{L}\\d)])?|(?<![\\p{L}\\d])(?:anglais|appelee?|ou|sigle)[ :]+(?:« ?|" ?)?)${word}(?=\\s*(?:[),;:.»"/]|en |ou |est ))`, "u");
  const fits = pages.filter((p) => {
    const categories = (p.categories ?? []).map((c) => c.title).join(" ");
    const all = fold(`${p.title} ${categories} ${body(p)}`);
    if (!body(p).trim() || /homonymie/i.test(categories) || UNFIT.test(all)) return false;
    // l'informatique doit être le sujet (titre, catégories, premières phrases), pas un détail plus loin
    if (!COMPUTING.test(fold(`${p.title} ${categories} ${shorten(body(p))}`))) return false;
    return p.direct || bare(p.title) === same(q) || synonym.test(fold(body(p).slice(0, 220)));
  });
  const order = (p: Page) => (bare(p.title) === same(q) ? 0 : p.direct ? 1 : 2);
  return fits.sort((a, b) => order(a) - order(b) || a.index - b.index)[0] ?? null;
}

async function ask(host: string, from: Record<string, string>): Promise<Page[]> {
  const params = new URLSearchParams({
    action: "query", format: "json", formatversion: "2", redirects: "1", ...from,
    prop: "extracts|categories|info", inprop: "url", exintro: "1", explaintext: "1", exlimit: "6", cllimit: "100", clshow: "!hidden",
  });
  const r = await fetch(`https://${host}/w/api.php?${params}`, { headers: { "User-Agent": "glossaire-educatif/1.0" }, signal: AbortSignal.timeout(5000), cache: "no-store" });
  if (!r.ok) throw new Error(`${host} ${r.status}`);
  return ((await r.json()) as { query?: { pages?: Page[] } }).query?.pages ?? [];
}

/**
 * La réponse, null si personne ne connaît ce mot. Un site après l'autre, le nom exact avant la recherche : le moins de demandes possible, car
 * Wikipédia refuse qui en envoie trop. Lève une erreur si un site n'a pas répondu et que l'autre n'a rien.
 */
export async function searchOnline(q: string): Promise<OnlineAnswer | null> {
  let failed = false;
  for (const { source, host } of SITES) {
    try {
      const named = await ask(host, { titles: `${q}|${q} (informatique)|${q} informatique` });
      const direct = named.map((p, i) => ({ ...p, index: i, direct: true }));
      const page = pickPage(direct, q) ?? pickPage(await ask(host, { generator: "search", gsrsearch: `${q} informatique`, gsrlimit: "6" }), q);
      if (page?.fullurl?.startsWith(`https://${host}/`)) return { title: page.title, text: shorten(body(page)), url: page.fullurl, source };
    } catch {
      failed = true;
    }
  }
  // Un site en panne : on ne dit pas « ce mot n'existe pas » (et on ne le retient pas).
  if (failed) throw new Error("source injoignable");
  return null;
}
