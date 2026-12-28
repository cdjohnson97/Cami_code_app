// Logique pure de l'extension (sans `vscode`) : le parcours, la progression locale et la fusion avec le
// compte. Le cours, le moteur et les correcteurs sont ceux du site, importés tels quels (`@/lib/…`).

import { CURRICULUM, PHASE_ORDER } from "@/lib/curriculum";
import { findDataMission, judgeData } from "@/lib/data/course";
import { dataPrelude } from "@/lib/data/run";
import { findMission } from "@/lib/git/course";
import { findHtmlMission, judgeHtml } from "@/lib/html/course";
import { findGameMission, judgeGame } from "@/lib/jeux/course";
import { GAME_PRELUDE } from "@/lib/jeux/engine";
import { ALL_PARTS, isChapterUnlocked, langKeyFor, MISSION_PARTS, PART_ORDER } from "@/lib/progress";
import { findSqlMission, judgeSql, MARKET } from "@/lib/sql/course";
import { runSql } from "@/lib/sql/engine";
import type { Chapter, CheckResult, EngineResult, Exercise, Phase } from "@/lib/types";

export type Lang = "pseudo" | "python" | "sql" | "html";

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

export type FoundExercise = { phase: Phase; chapter: Chapter; exercise: Exercise; lang: Lang; /** code caché avant celui de l'élève (données, jeu) : pour les erreurs en direct */ prelude?: string; /** Git, SQL, Sites web, Données, Jeux : « lancer » et « vérifier » ne font qu'un */ mission?: boolean; /** écrit par un·e prof : corrigé par le serveur (homework.ts) */ custom?: boolean };

const phases = (): Phase[] => (PHASE_ORDER as string[]).map((id) => CURRICULUM[id]).filter(Boolean);

type Found = { message: string; line: number | null };
/** Comment lancer et corriger une mission qui s'écrit dans un fichier ; null pour Git. */
function missionKind(id: string): { lang: Lang; prelude?: string; judge: (code: string) => { ok: boolean; message: string; output?: string[]; error: Found | null } } | null {
  const sql = findSqlMission(id);
  if (sql)
    return { lang: "sql", judge: (code) => {
      const { notes, error } = runSql(MARKET, code);
      const v = judgeSql(sql, code);
      return { ok: v.ok, message: v.message, output: notes, error: error ? { message: [error.message, error.hint].filter(Boolean).join(" "), line: error.line || null } : null };
    } };
  const html = findHtmlMission(id);
  if (html) return { lang: "html", judge: (code) => { const v = judgeHtml(html, code); return { ...v, error: v.problem ? { message: v.problem.message, line: v.problem.line || null } : null }; } };
  const data = findDataMission(id);
  if (data) return { lang: "python", prelude: dataPrelude(data.data), judge: (code) => { const v = judgeData(data, code); return { ...v, output: v.run.output, error: v.run.error }; } };
  const game = findGameMission(id);
  if (game) return { lang: "python", prelude: GAME_PRELUDE, judge: (code) => { const v = judgeGame(game, code); return { ...v, error: v.error && { message: v.error.message, line: v.error.line } }; } };
  return null;
}

/** Une mission, sous la même forme qu'un exercice du cours : même fichier, mêmes boutons, mêmes collages comptés. */
function missionExercise(id: string): FoundExercise | null {
  const kind = missionKind(id);
  const e = kind && missionEntry(id);
  if (!e) return null;
  // Les fins de ligne Windows sont retirées : les correcteurs sont ceux du site.
  const judge = (code: string) => kind.judge(code.replace(/\r\n/g, "\n"));
  const run = (code: string): EngineResult => {
    const v = judge(code);
    return { success: !v.error, output: v.output ?? [], globals: {}, error: v.error };
  };
  const checker = (_: EngineResult, code: string): CheckResult => {
    const v = judge(code);
    return { pass: v.ok, message: v.message };
  };
  return { phase: { ...e.phase, run }, chapter: e.chapter, exercise: { ...e.exercise, checker }, lang: kind.lang, prelude: kind.prelude, mission: true };
}

/** La partie, le chapitre et l'énoncé d'une mission. */
export function missionEntry(id: string): { phase: Phase; chapter: Chapter; exercise: Exercise } | null {
  for (const phase of MISSION_PARTS)
    for (const chapter of phase.chapters) {
      const exercise = chapter.exercises.find((e) => e.id === id);
      if (exercise) return { phase, chapter, exercise };
    }
  return null;
}
export const isGitMission = (id: string) => !!findMission(id);

/** Un exercice qui s'écrit dans un fichier : ceux du cours et les missions (Git se fait dans un terminal, voir git.ts). */
export function findExercise(id: string): FoundExercise | null {
  for (const phase of phases()) {
    for (const chapter of phase.chapters) {
      const exercise = chapter.exercises.find((e) => e.id === id);
      if (exercise) return { phase, chapter, exercise, lang: langKeyFor(phase.id) };
    }
  }
  return missionExercise(id);
}

const EXT: Record<Lang, string> = { pseudo: "algo", python: "py", sql: "sql", html: "html" };
/** Les fichiers d'exercice : « <id>.<extension> ». Un exercice de prof, `custom:<id>`, s'écrit `custom-<id>`. */
export const FILE_GLOB = "**/*.{algo,py,sql,html}";
export const idOfFile = (name: string) => name.replace(/\.(algo|py|sql|html)$/, "").replace(/^custom-/, "custom:");
/** Chemin du fichier de l'exercice, relatif au dossier KyaCode : `<chapitre>/<exercice>.algo|.py|.sql|.html`. */
export const exerciseFileName = (f: FoundExercise) =>
  `${f.chapter.id}/${f.exercise.id.replace(":", "-")}.${EXT[f.lang]}`;

export type TreePhase = {
  id: string;
  label: string;
  short: string;
  chapters: { id: string; title: string; unlocked: boolean; done: number; exercises: { id: string; title: string; done: boolean; started: boolean }[] }[];
};

/** Le cours (Algo, Python, Avancé, IA). Les parties à missions sont à part : voir `missionTree`. */
export const treeOf = (local: LocalProgress): TreePhase[] => phases().map((p) => treePhase(p, local));

/** Protection (questions à cocher), Linux et Docker (leur terminal) se font sur le site. */
const SITE_ONLY = ["protection", "linux", "docker"];

/** Git, SQL, Sites web, Données, Jeux. Comme sur le site, il faut un compte, et les chapitres s'ouvrent l'un après l'autre. */
export const missionTree = (local: LocalProgress, signedIn: boolean): TreePhase[] =>
  MISSION_PARTS.filter((p) => !SITE_ONLY.includes(p.id)).map((p) => treePhase(p, local)).map((p) => (signedIn ? p : { ...p, chapters: p.chapters.map((c) => ({ ...c, unlocked: false })) }));

/** Tout le parcours, dans l'ordre du site. */
export const fullTree = (local: LocalProgress, signedIn: boolean): TreePhase[] =>
  [...treeOf(local), ...missionTree(local, signedIn)].sort((a, b) => PART_ORDER.indexOf(a.id) - PART_ORDER.indexOf(b.id));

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

/** `failedBefore` : null pour une mission, dont les essais ne sont pas comptés. */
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
  const chapters = ALL_PARTS.filter((p) => !SITE_ONLY.includes(p.id)).flatMap((p) => p.chapters);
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
