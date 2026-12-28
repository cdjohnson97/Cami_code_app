// Pure progress-tracking helpers — hand-ported (not extracted) from the original app's
// closure-over-a-global-`state` versions into explicit, testable functions that take the
// relevant state as an argument. Small and easy to verify by inspection.
import { GIT_CHAPTERS } from "./git/course";
import { SQL_CHAPTERS } from "./sql/course";
import { DATA_CHAPTERS } from "./data/course";
import { GAME_CHAPTERS } from "./jeux/course";
import { HTML_CHAPTERS } from "./html/course";
import { DOCKER_CHAPTERS } from "./docker/course";
import { LINUX_CHAPTERS, linuxReadable } from "./linux/course";
import { PROTECTION_CHAPTERS, protectionSolution, protectionStarter } from "./protection/course";
import { CURRICULUM, PHASE_ORDER } from "./curriculum";
import type { Badge, BadgeCheckContext, Chapter, Gender, Phase } from "./types";

export type FlatEntry = { phase: Phase; chapter: Chapter; indexInPhase: number };

/** Les chapitres du cours (Algo, Python, Avancé, IA), sans les parties à missions (Git, SQL…) : voir `allChapters`. */
export function flatChapters(): FlatEntry[] {
  const list: FlatEntry[] = [];
  PHASE_ORDER.forEach((pid: string) => {
    const phase = CURRICULUM[pid];
    phase.chapters.forEach((ch: Chapter, idx: number) => list.push({ phase, chapter: ch, indexInPhase: idx }));
  });
  return list;
}

/** Texte d'une mission → HTML, comme les énoncés du cours (`code` entre accents graves). */
const toHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/`([^`]+)`/g, "<code>$1</code>");

type MissionChapter = { id: string; title: string; intro: string[]; missions: { id: string; title: string; text: string[]; hints: string[]; solution: string | string[]; starter?: string }[] };
/** Une partie à missions (Git, SQL, HTML, Données), sous la même forme que les autres (menu, accueil, statistiques, suivi). Ses missions se font sur /<id>. */
const missionPart = (id: string, shortLabel: string, langTag: string, chapters: MissionChapter[]): Phase => ({
  id,
  label: `Partie ${PART_ORDER.indexOf(id) + 1}`,
  shortLabel,
  langTag,
  run: () => ({ ok: false, output: [], trace: [] }) as unknown as ReturnType<Phase["run"]>,
  chapters: chapters.map((c): Chapter => ({
    id: c.id,
    title: c.title,
    intro: c.intro,
    example: { code: "" },
    exercises: c.missions.map((m) => ({ id: m.id, title: m.title, instr: m.text.map(toHtml).join(" "), starter: m.starter ?? "", hints: m.hints, solution: [m.solution].flat().join("\n"), checker: () => ({ pass: false, message: "" }) })),
  })),
});
const readable = (c: (typeof LINUX_CHAPTERS)[number]) => ({ ...c, missions: c.missions.map((m) => ({ ...m, solution: m.solution.map(linuxReadable) })) });
/**
 * L'ORDRE DU PARCOURS, choisi par l'utilisateur (2026-12-28). Les numéros (« Partie 3 ») en viennent ; ceux des quatre parties du cours sont
 * écrits dans curriculum.ts et vérifiés par tests/unit/ordre.test.ts. Penser en Algo, écrire en Python, aller plus loin (Avancé),
 * s'entraîner avec des Jeux ; puis les bases (SQL) et les Données, avant l'IA ; puis publier : Sites web, Protection, Linux, Docker, Git.
 */
export const PART_ORDER = ["algo", "python", "avance", "jeux", "sql", "data", "ia", "html", "protection", "linux", "docker", "git"];
const inOrder = (a: Phase, b: Phase) => PART_ORDER.indexOf(a.id) - PART_ORDER.indexOf(b.id);

export const MISSION_PARTS: Phase[] = [
  missionPart("git", "Git", "terminal", GIT_CHAPTERS),
  missionPart("sql", "SQL", "sql", SQL_CHAPTERS),
  missionPart("html", "Sites web", "html", HTML_CHAPTERS),
  missionPart("data", "Données", "python", DATA_CHAPTERS),
  missionPart("jeux", "Jeux", "python", GAME_CHAPTERS),
  missionPart("protection", "Protection", "python", PROTECTION_CHAPTERS.map((c) => ({ ...c, missions: c.missions.map((m) => ({ ...m, solution: protectionSolution(m), starter: protectionStarter(m) })) }))),
  missionPart("linux", "Linux", "terminal", LINUX_CHAPTERS.map(readable)),
  missionPart("docker", "Docker", "terminal", DOCKER_CHAPTERS.map(readable)),
].sort(inOrder);

/** Toutes les parties du parcours, parties à missions comprises : ce sont elles qui comptent dans la progression et le certificat. */
export const ALL_PARTS: Phase[] = [...PHASE_ORDER.map((pid: string) => CURRICULUM[pid]), ...MISSION_PARTS].sort(inOrder);

export function allChapters(): FlatEntry[] {
  return ALL_PARTS.flatMap((phase) => phase.chapters.map((chapter, indexInPhase) => ({ phase, chapter, indexInPhase })));
}

/** La partie à missions (Git, SQL, HTML, Données) qui contient ce chapitre. */
export const missionPartOf = (chapterId: string) => MISSION_PARTS.find((p) => p.chapters.some((c) => c.id === chapterId));

export function findChapterEntry(id: string): FlatEntry | undefined {
  return allChapters().find((x) => x.chapter.id === id);
}

export function totalExerciseCount(): number {
  return allChapters().reduce((n, x) => n + x.chapter.exercises.length, 0);
}

export function completedCount(completed: Record<string, boolean>): number {
  let n = 0;
  allChapters().forEach((x) => x.chapter.exercises.forEach((ex) => { if (completed[ex.id]) n++; }));
  return n;
}

export function chapterDone(chapter: Chapter, completed: Record<string, boolean>): boolean {
  return chapter.exercises.every((ex) => completed[ex.id]);
}

/** True when the chapter was not finished with `before` and is with `after` — i.e. the
 *  exercise(s) just solved completed it. Drives the "Chapitre terminé" celebration. */
export function chapterJustFinished(
  chapterId: string,
  before: Record<string, boolean>,
  after: Record<string, boolean>
): boolean {
  const entry = findChapterEntry(chapterId);
  if (!entry) return false;
  return !chapterDone(entry.chapter, before) && chapterDone(entry.chapter, after);
}

export function langKeyFor(phaseId: string): "pseudo" | "python" {
  return phaseId === "algo" ? "pseudo" : "python";
}

export function firstUnfinishedChapterId(completed: Record<string, boolean>): string {
  const flat = allChapters();
  const found = flat.find((x) => !chapterDone(x.chapter, completed));
  return found ? found.chapter.id : flat[0].chapter.id;
}

export function isLastChapterOfPhase(phase: Phase, chapter: Chapter): boolean {
  return phase.chapters[phase.chapters.length - 1].id === chapter.id;
}

export function isChapterUnlocked(chapterId: string, completed: Record<string, boolean>): boolean {
  // Les parties à missions s'ouvrent dès qu'on a un compte, puis un chapitre après l'autre.
  const part = missionPartOf(chapterId);
  if (part) {
    const i = part.chapters.findIndex((c) => c.id === chapterId);
    return i === 0 || chapterDone(part.chapters[i - 1], completed);
  }
  const flat = flatChapters();
  const idx = flat.findIndex((x) => x.chapter.id === chapterId);
  if (idx <= 0) return true; // unknown id, or the very first chapter — never locked
  return chapterDone(flat[idx - 1].chapter, completed);
}

/** Chapters open without an account; from the next one on, Google sign-in is required. */
export const FREE_CHAPTER_COUNT = 1;

export function chapterNeedsAccount(chapterId: string): boolean {
  if (missionPartOf(chapterId)) return true;
  const idx = flatChapters().findIndex((x) => x.chapter.id === chapterId);
  return idx >= FREE_CHAPTER_COUNT;
}

export function nextChapterAfter(chapterId: string): Chapter | null {
  const flat = allChapters();
  const idx = flat.findIndex((x) => x.chapter.id === chapterId);
  return idx >= 0 && flat[idx + 1] ? flat[idx + 1].chapter : null;
}

export function prevChapterBefore(chapterId: string): Chapter | null {
  const flat = allChapters();
  const idx = flat.findIndex((x) => x.chapter.id === chapterId);
  return idx > 0 ? flat[idx - 1].chapter : null;
}

export function phaseProgress(phase: Phase, completed: Record<string, boolean>) {
  const total = phase.chapters.reduce((n, c) => n + c.exercises.length, 0);
  const done = phase.chapters.reduce((n, c) => n + c.exercises.filter((ex) => completed[ex.id]).length, 0);
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

const partDone = (id: string, completed: Record<string, boolean>) => ALL_PARTS.find((p) => p.id === id)!.chapters.every((c) => chapterDone(c, completed));

// -- Badges ----------------------------------------------------------------
// Hand-ported from the original BADGES array: the `check` functions there closed over a global
// mutable `state` object plus a handful of bare helper calls (completedCount(), flatChapters()...).
// Here they take an explicit BadgeCheckContext instead — same conditions, just passed in rather
// than reached for via a global.
export const BADGES: Badge[] = [
  { id: "premier-pas", icon: "🌱", title: "Premier pas", desc: "Réussir ton tout premier exercice.",
    check: (ctx) => completedCount(ctx.completed) >= 1 },
  { id: "sans-faute", icon: "🎯", title: "Sans faute", desc: "Réussir un exercice du tout premier coup.",
    check: (ctx) => Object.entries(ctx.passAttempts).some(([id, a]) => a === 0 && !ctx.usedSolution?.[id] && !ctx.usedPaste?.[id]) },
  { id: "perseverant", icon: "💪", title: "Persévérant·e", titles: { m: "Persévérant", f: "Persévérante" }, desc: "Réussir un exercice après plusieurs essais, sans lâcher.",
    check: (ctx) => Object.entries(ctx.passAttempts).some(([id, a]) => a >= 3 && !ctx.usedSolution?.[id] && !ctx.usedPaste?.[id]) },
  { id: "premier-chapitre", icon: "📘", title: "Premier chapitre", desc: "Terminer un chapitre entier.",
    check: (ctx) => allChapters().some((x) => chapterDone(x.chapter, ctx.completed)) },
  { id: "mi-parcours", icon: "🌗", title: "Mi-parcours", desc: "Passer la moitié du parcours KyaCode.",
    check: (ctx) => completedCount(ctx.completed) >= Math.ceil(totalExerciseCount() / 2) },
  { id: "algo-maitrise", icon: "🧠", title: "Logique maîtrisée", desc: "Terminer toute la partie Algo.",
    check: (ctx) => CURRICULUM.algo.chapters.every((c: Chapter) => chapterDone(c, ctx.completed)) },
  { id: "pythoniste", icon: "🐍", title: "Pythoniste", desc: "Terminer toute la partie Python.",
    check: (ctx) => CURRICULUM.python.chapters.every((c: Chapter) => chapterDone(c, ctx.completed)) },
  { id: "avance-maitrise", icon: "🧩", title: "Python avancé", desc: "Terminer toute la partie Python avancé.",
    check: (ctx) => CURRICULUM.avance.chapters.every((c: Chapter) => chapterDone(c, ctx.completed)) },
  { id: "ia-explorer", icon: "🤖", title: "Explorateur·rice IA", titles: { m: "Explorateur IA", f: "Exploratrice IA" }, desc: "Terminer toute la partie Intelligence artificielle.",
    check: (ctx) => CURRICULUM.ia.chapters.every((c: Chapter) => chapterDone(c, ctx.completed)) },
  { id: "parcours-complet", icon: "🏆", title: "Parcours complet", desc: `Terminer les ${totalExerciseCount()} exercices de KyaCode.`,
    check: (ctx) => completedCount(ctx.completed) >= totalExerciseCount() },
  { id: "git-maitrise", icon: "🌿", title: "Git maîtrisé", desc: "Réussir toutes les missions du parcours Git.",
    check: (ctx) => partDone("git", ctx.completed) },
  { id: "sql-maitrise", icon: "🗄️", title: "SQL maîtrisé", desc: "Réussir toutes les missions du parcours SQL.",
    check: (ctx) => partDone("sql", ctx.completed) },
  { id: "html-maitrise", icon: "🌐", title: "Bâtisseur de sites", titles: { f: "Bâtisseuse de sites", m: "Bâtisseur de sites" }, desc: "Réussir toutes les missions du parcours Sites web.",
    check: (ctx) => partDone("html", ctx.completed) },
  { id: "data-maitrise", icon: "📊", title: "Œil de lynx", desc: "Réussir toutes les missions du parcours Données.",
    check: (ctx) => partDone("data", ctx.completed) },
  { id: "jeux-maitrise", icon: "🎮", title: "Créateur·rice de jeux", titles: { m: "Créateur de jeux", f: "Créatrice de jeux" }, desc: "Réussir toutes les missions du parcours Jeux.",
    check: (ctx) => partDone("jeux", ctx.completed) },
  { id: "protection-maitrise", icon: "🛡️", title: "Gardien·ne du web", titles: { m: "Gardien du web", f: "Gardienne du web" }, desc: "Réussir toutes les missions du parcours Protection.",
    check: (ctx) => partDone("protection", ctx.completed) },
  { id: "linux-maitrise", icon: "🐧", title: "Maître·sse du serveur", titles: { m: "Maître du serveur", f: "Maîtresse du serveur" }, desc: "Réussir toutes les missions du parcours Linux.",
    check: (ctx) => partDone("linux", ctx.completed) },
  { id: "docker-maitrise", icon: "📦", title: "Capitaine du port", desc: "Réussir toutes les missions du parcours Docker.",
    check: (ctx) => partDone("docker", ctx.completed) },
  { id: "streak-3", icon: "🔥", title: "3 jours de suite", desc: "Revenir 3 jours d'affilée.",
    check: (ctx) => ctx.streak >= 3 },
  { id: "streak-7", icon: "⚡", title: "Une semaine de suite", desc: "Revenir 7 jours d'affilée.",
    check: (ctx) => ctx.streak >= 7 },
];

/** Badge title agreeing with the learner's choice (inclusive form when none). */
export function badgeTitle(badge: Badge, gender: Gender): string {
  if (gender && badge.titles) return badge.titles[gender];
  return badge.title;
}

export function evaluateBadges(ctx: BadgeCheckContext, earnedBadges: Record<string, boolean>): Badge[] {
  const newlyEarned: Badge[] = [];
  BADGES.forEach((b) => {
    if (!earnedBadges[b.id] && b.check(ctx)) newlyEarned.push(b);
  });
  return newlyEarned;
}
