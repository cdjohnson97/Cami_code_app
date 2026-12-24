// The app's URLs. Single source of truth shared by the server (which pages exist, their <title>)
// and the client (navigation, active link, back/forward). The app itself stays one long-lived
// client tree — see app/(parcours)/ — the URL just says which view it shows.
import { findProModule, PRO_PAGES } from "./pro/course";
import { PRO_TOOLS } from "./pro/tools";
import { findChapterEntry, flatChapters, MISSION_PARTS, missionPartOf } from "./progress";

export type View = "home" | "carte" | "glossaire" | "stats" | "sandbox" | "certificat" | "badges" | "reglages" | "kya" | "atelier" | "complexite" | "complexite-python" | "guide" | "git" | "sql" | "html" | "data" | "jeux" | "protection" | "linux" | "docker" | "vrai-linux" | "pro" | "bienvenue";
/** `partChapter` : /git/<chapitre>, /sql/<chapitre> ou /html/<chapitre>, un chapitre précis d'une partie à missions ; /pro/<module>. */
export type Route = { view: View; partChapter?: string } | { view: "chapter"; chapterId: string };

export const HOME: Route = { view: "home" };

const CHAPTER_SEGMENT = "chapitre";

/** URL segment of each non-chapter view (French, like the rest of the app). */
const SLUGS: Record<Exclude<View, "home">, string> = {
  carte: "carte",
  glossaire: "glossaire",
  stats: "stats",
  sandbox: "bac-a-sable",
  certificat: "certificat",
  badges: "badges",
  reglages: "reglages",
  kya: "kya",
  atelier: "atelier",
  complexite: "complexite",
  "complexite-python": "complexite-python",
  guide: "guide",
  git: "git",
  sql: "sql",
  html: "html",
  data: "donnees",
  jeux: "jeux",
  protection: "protection",
  linux: "linux",
  docker: "docker",
  "vrai-linux": "vrai-linux",
  pro: "pro",
  bienvenue: "bienvenue",
};
const VIEW_BY_SLUG = Object.fromEntries(Object.entries(SLUGS).map(([view, slug]) => [slug, view])) as Record<string, View>;

const SITE_TITLE = "KyaCode — apprendre à coder et découvrir l'IA";
const VIEW_TITLES: Record<Exclude<View, "home">, string> = {
  carte: "Carte du voyage",
  glossaire: "Glossaire",
  stats: "Mes statistiques",
  sandbox: "Bac à sable",
  certificat: "Certificat",
  badges: "Badges",
  reglages: "Réglages",
  kya: "L'histoire de Kya",
  atelier: "L'atelier de Kya",
  complexite: "Le voyage du grand O",
  "complexite-python": "Le voyage du grand O en Python",
  guide: "Guide : l'éditeur et VS Code",
  git: "Git : garder toutes ses versions",
  sql: "SQL : interroger une base de données",
  html: "Sites web : lire, réparer et créer une page",
  data: "Données : calculer, dessiner, vérifier",
  jeux: "Jeux en Python : créer, jouer, réparer",
  protection: "Protection : repérer les pièges et se défendre",
  linux: "Linux : piloter un vrai serveur",
  docker: "Docker : mettre son app en ligne",
  "vrai-linux": "Un vrai Linux dans ton navigateur",
  pro: "KyaCode Pro : l'intelligence artificielle au travail",
  bienvenue: "Bienvenue",
};

/** Pages plein écran, sans menu ni barre latérale : une histoire avec Kya, l'espace KyaCode Pro, ou l'accueil commun. */
export const STORY_VIEWS: View[] = ["kya", "complexite", "complexite-python", "pro", "bienvenue"];

/** Le voyage du grand O de chaque chapitre « complexité ». */
export const GRAND_O_VOYAGES: Record<string, View> = { "a-complexite": "complexite", "p-complexite": "complexite-python" };

/** A goTo() target — "home", a view name ("carte", "sandbox"…) or a chapter id — as a route. */
export function routeForTarget(target: string): Route {
  if (target === "home") return HOME;
  if (target in SLUGS) return { view: target as View };
  if (target.startsWith("pro/")) return { view: "pro", partChapter: target.slice(4) };
  const part = missionPartOf(target);
  if (part) return { view: part.id as "git" | "sql" | "html" | "data" | "jeux" | "protection" | "linux" | "docker", partChapter: target };
  return { view: "chapter", chapterId: target };
}

export function pathFor(route: Route): string {
  if (route.view === "chapter") return `/${CHAPTER_SEGMENT}/${encodeURIComponent(route.chapterId)}`;
  if (route.view === "home") return "/";
  if (route.partChapter) return `/${SLUGS[route.view]}/${route.partChapter}`;
  return `/${SLUGS[route.view]}`;
}

export const sameRoute = (a: Route, b: Route) => pathFor(a) === pathFor(b);

/** Path segments → route, or null when the path isn't a page of the app (→ 404). */
export function routeFromSegments(segments: string[]): Route | null {
  if (segments.length === 0) return HOME;
  if (segments.length === 1) {
    const view = VIEW_BY_SLUG[segments[0]];
    return view ? { view } : null;
  }
  if (segments.length === 2 && segments[0] === CHAPTER_SEGMENT && !missionPartOf(segments[1]) && findChapterEntry(segments[1])) {
    return { view: "chapter", chapterId: segments[1] };
  }
  if (segments.length === 2 && segments[0] === "pro") return PRO_PAGES.includes(segments[1]) ? { view: "pro", partChapter: segments[1] } : null;
  if (segments.length === 2 && missionPartOf(segments[1])?.id === VIEW_BY_SLUG[segments[0]]) return routeForTarget(segments[1]);
  return null;
}

export function routeFromPath(pathname: string): Route | null {
  try {
    return routeFromSegments(pathname.split("/").filter(Boolean).map(decodeURIComponent));
  } catch {
    return null; // malformed %-escape
  }
}

export function titleFor(route: Route): string {
  if (route.view === "home") return SITE_TITLE;
  if (route.view === "chapter") {
    const entry = findChapterEntry(route.chapterId);
    return entry ? `${entry.chapter.title} · ${entry.phase.label} · KyaCode` : "KyaCode";
  }
  if (route.view === "pro" && route.partChapter) return `${(findProModule(route.partChapter) ?? PRO_TOOLS.find((t) => t.id === route.partChapter))?.title ?? "Attestation"} · KyaCode Pro`;
  const entry = route.partChapter && findChapterEntry(route.partChapter);
  if (entry) return `${entry.chapter.title} · ${entry.phase.shortLabel} · KyaCode`;
  return `${VIEW_TITLES[route.view]} · KyaCode`;
}

/** Every page of the app as path segments — what the server pre-renders (anything else is a 404). */
export function allRouteSegments(): string[][] {
  return [
    [],
    ...Object.values(SLUGS).map((slug) => [slug]),
    ...flatChapters().map((x) => [CHAPTER_SEGMENT, x.chapter.id]),
    ...PRO_PAGES.map((p) => ["pro", p]),
    ...MISSION_PARTS.flatMap((p) => p.chapters.map((c) => [SLUGS[p.id as "git"], c.id])),
  ];
}
