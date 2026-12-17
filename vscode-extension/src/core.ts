// Logique pure de l'extension (sans `vscode`) : le parcours, la progression locale et la fusion avec le
// compte. Le cours, le moteur et les correcteurs sont ceux du site, importés tels quels (`@/lib/…`).

import { CURRICULUM, PHASE_ORDER } from "@/lib/curriculum";
import { findMission } from "@/lib/git/course";
import { isChapterUnlocked, langKeyFor, MISSION_PARTS as SITE_PARTS } from "@/lib/progress";
import { findSqlMission, judgeSql, MARKET } from "@/lib/sql/course";
import { runSql } from "@/lib/sql/engine";
import type { Chapter, CheckResult, EngineResult, Exercise, Phase } from "@/lib/types";

export type Lang = "pseudo" | "python" | "sql";

/** Ce que l'extension garde sur l'ordinateur (et envoie au compte quand on est connecté·e). */
export type LocalProgress = {
  completed: Record<string, boolean>;
  completedAt: Record<string, number>;
  passAttempts: Record<string, number>;
  code: Record<string, string>;
  pasteTimes: number[];
  usedPaste: Record<string, boolean>;
  usedSolution: Record<string, boolean>;
};

export const emptyLocal = (): LocalProgress => ({
  completed: {}, completedAt: {}, passAttempts: {}, code: {}, pasteTimes: [], usedPaste: {}, usedSolution: {},
});

/** Git et SQL. Les autres parties à missions (aperçu de page, graphiques, jeux) se font sur le site. */
const MISSION_PARTS = SITE_PARTS.filter((p) => p.id === "git" || p.id === "sql");

export type FoundExercise = { phase: Phase; chapter: Chapter; exercise: Exercise; lang: Lang };

const phases = (): Phase[] => (PHASE_ORDER as string[]).map((id) => CURRICULUM[id]).filter(Boolean);

/** Une mission SQL, sous la même forme qu'un exercice du cours : même fichier, mêmes boutons, mêmes collages comptés. */
function sqlExercise(id: string): FoundExercise | null {
  const m = findSqlMission(id);
  const e = m && missionEntry(id);
  if (!e) return null;
  const run = (code: string): EngineResult => {
    const { notes, error } = runSql(MARKET, code);
    return { success: !error, output: notes, globals: {}, error: error ? { message: [error.message, error.hint].filter(Boolean).join(" "), line: error.line || null } : null };
  };
  const checker = (_: EngineResult, code: string): CheckResult => {
    const v = judgeSql(m, code);
    return { pass: v.ok, message: v.message };
  };
  return { phase: { ...e.phase, run }, chapter: e.chapter, exercise: { ...e.exercise, checker }, lang: "sql" };
}

/** La partie, le chapitre et l'énoncé d'une mission Git ou SQL. */
export function missionEntry(id: string): { phase: Phase; chapter: Chapter; exercise: Exercise } | null {
  for (const phase of MISSION_PARTS)
    for (const chapter of phase.chapters) {
      const exercise = chapter.exercises.find((e) => e.id === id);
      if (exercise) return { phase, chapter, exercise };
    }
  return null;
}
export const isGitMission = (id: string) => !!findMission(id);

/** Un exercice qui s'écrit dans un fichier : ceux du cours et les missions SQL (Git se fait dans un terminal, voir git.ts). */
export function findExercise(id: string): FoundExercise | null {
  for (const phase of phases()) {
    for (const chapter of phase.chapters) {
      const exercise = chapter.exercises.find((e) => e.id === id);
      if (exercise) return { phase, chapter, exercise, lang: langKeyFor(phase.id) };
    }
  }
  return sqlExercise(id);
}

const EXT: Record<Lang, string> = { pseudo: "algo", python: "py", sql: "sql" };
/** Chemin du fichier de l'exercice, relatif au dossier KyaCode : `<chapitre>/<exercice>.algo|.py|.sql`. */
export const exerciseFileName = (f: FoundExercise) =>
  `${f.chapter.id}/${f.exercise.id}.${EXT[f.lang]}`;

export type TreePhase = {
  id: string;
  label: string;
  short: string;
  chapters: { id: string; title: string; unlocked: boolean; done: number; exercises: { id: string; title: string; done: boolean; started: boolean }[] }[];
};

/** Le cours (les 4 premières parties). Git et SQL sont à part : voir `missionTree`. */
export const treeOf = (local: LocalProgress): TreePhase[] => phases().map((p) => treePhase(p, local));

/** Git et SQL. Comme sur le site, il faut un compte, et les chapitres s'ouvrent l'un après l'autre. */
export const missionTree = (local: LocalProgress, signedIn: boolean): TreePhase[] =>
  MISSION_PARTS.map((p) => treePhase(p, local)).map((p) => (signedIn ? p : { ...p, chapters: p.chapters.map((c) => ({ ...c, unlocked: false })) }));

function treePhase(phase: Phase, local: LocalProgress): TreePhase {
  return {
    id: phase.id,
    label: phase.label,
    short: phase.shortLabel,
    chapters: phase.chapters.map((chapter) => ({
      id: chapter.id,
      title: chapter.title,
      unlocked: isChapterUnlocked(chapter.id, local.completed),
      done: chapter.exercises.filter((e) => local.completed[e.id]).length,
      exercises: chapter.exercises.map((e) => ({
        id: e.id,
        title: e.title,
        done: !!local.completed[e.id],
        started: local.code[e.id] !== undefined && local.code[e.id] !== e.starter,
      })),
    })),
  };
}

export const runCode = (f: FoundExercise, code: string): EngineResult => f.phase.run(code);

export function verdictFor(f: FoundExercise, code: string): CheckResult & { result: EngineResult } {
  const result = runCode(f, code);
  return { ...f.exercise.checker(result, code), result };
}

/** `failedBefore` : null pour une mission Git ou SQL, dont les essais ne sont pas comptés. */
export function recordPass(local: LocalProgress, id: string, failedBefore: number | null, now: number): LocalProgress {
  if (local.completed[id]) return local;
  return {
    ...local,
    completed: { ...local.completed, [id]: true },
    completedAt: { ...local.completedAt, [id]: now },
    passAttempts: failedBefore === null ? local.passAttempts : { ...local.passAttempts, [id]: failedBefore },
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const pick = <T>(v: unknown, ok: (x: unknown) => x is T): Record<string, T> =>
  isObj(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => ok(x))) as Record<string, T> : {};
const isTrue = (x: unknown): x is boolean => x === true;
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isStr = (x: unknown): x is string => typeof x === "string";

/**
 * Réunit la progression de l'ordinateur et celle du compte, comme le site à la connexion : une réussite
 * d'un côté compte, la date la plus ancienne gagne, le code de l'ordinateur passe devant.
 */
export function mergeWithAccount(local: LocalProgress, account: unknown): LocalProgress {
  const a = isObj(account) ? account : {};
  const completedAt = { ...pick(a.completedAt, isNum) };
  for (const [id, t] of Object.entries(local.completedAt)) completedAt[id] = id in completedAt ? Math.min(completedAt[id], t) : t;
  const pastes = Array.isArray(a.pasteTimes) ? a.pasteTimes.filter(isNum) : [];
  return {
    completed: { ...pick(a.completed, isTrue), ...local.completed },
    completedAt,
    passAttempts: { ...pick(a.passAttempts, isNum), ...local.passAttempts },
    code: { ...pick(a.code, isStr), ...local.code },
    pasteTimes: [...new Set([...local.pasteTimes, ...pastes])].sort((x, y) => x - y).slice(-50),
    usedPaste: { ...pick(a.usedPaste, isTrue), ...local.usedPaste },
    usedSolution: { ...pick(a.usedSolution, isTrue), ...local.usedSolution },
  };
}

/** L'exercice à ouvrir après `id` : le suivant du chapitre, sinon le premier du chapitre suivant (s'il est ouvert). */
export function nextExercise(id: string, local: LocalProgress): { id: string; title: string } | null {
  const chapters = (missionEntry(id) ? MISSION_PARTS : phases()).flatMap((p) => p.chapters);
  const ci = chapters.findIndex((c) => c.exercises.some((e) => e.id === id));
  if (ci < 0) return null;
  const list = chapters[ci].exercises;
  const after = list.slice(list.findIndex((e) => e.id === id) + 1);
  const pick = after.find((e) => !local.completed[e.id]) ?? after[0];
  if (pick) return { id: pick.id, title: pick.title };
  const next = chapters[ci + 1];
  if (!next || !isChapterUnlocked(next.id, local.completed)) return null;
  return { id: next.exercises[0].id, title: next.exercises[0].title };
}

/** Le titre du chapitre de `id` s'il vient d'être entièrement réussi, sinon null. */
export function finishedChapter(id: string, local: LocalProgress): string | null {
  const f = missionEntry(id) ?? findExercise(id);
  return f && f.chapter.exercises.every((e) => local.completed[e.id]) ? f.chapter.title : null;
}

/** Le texte sans espaces : sert à reconnaître un bloc même quand VS Code a refait son indentation. */
export const squash = (text: string) => text.replace(/\s+/g, "");

/**
 * Un bloc de code arrivé d'un coup sans passer par le presse-papiers : typiquement une suggestion
 * d'assistant (Copilot…) acceptée avec Tab. Les blocs proposés par KyaCode (`own`, sans espaces) ne comptent pas,
 * ni un retour à la ligne avec son indentation.
 */
/**
 * Ce qui a été ajouté entre deux versions d'un fichier : le texte du nouveau entre le début commun et la
 * fin commune. Marche quel que soit le chemin (frappe, collage, agent qui modifie en plusieurs morceaux
 * ou réécrit le fichier sur le disque). Les fins de ligne Windows ne comptent pas.
 */
export function insertedPart(before: string, after: string): string {
  const a = before.replace(/\r\n/g, "\n");
  const b = after.replace(/\r\n/g, "\n");
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  let q = 0;
  while (q < a.length - p && q < b.length - p && a[a.length - 1 - q] === b[b.length - 1 - q]) q++;
  return b.slice(p, b.length - q);
}

export function isBlockInsert(inserted: string, own: ReadonlySet<string>): boolean {
  const body = squash(inserted);
  if (body.length < 30) return false;
  if (!inserted.includes("\n") && inserted.trim().length < 40) return false;
  return !own.has(body);
}
