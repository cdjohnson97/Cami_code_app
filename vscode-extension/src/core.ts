// Logique pure de l'extension (sans `vscode`) : le parcours, la progression locale et la fusion avec le
// compte. Le cours, le moteur et les correcteurs sont ceux du site, importés tels quels (`@/lib/…`).

import { CURRICULUM, PHASE_ORDER } from "@/lib/curriculum";
import { isChapterUnlocked, langKeyFor } from "@/lib/progress";
import type { Chapter, CheckResult, EngineResult, Exercise, Phase } from "@/lib/types";

export type Lang = "pseudo" | "python";

/** Ce que l'extension garde sur l'ordinateur (et envoie au compte quand on est connecté·e). */
export type LocalProgress = {
  completed: Record<string, boolean>;
  completedAt: Record<string, number>;
  passAttempts: Record<string, number>;
  code: Record<string, string>;
  pasteTimes: number[];
  usedPaste: Record<string, boolean>;
};

export const emptyLocal = (): LocalProgress => ({
  completed: {}, completedAt: {}, passAttempts: {}, code: {}, pasteTimes: [], usedPaste: {},
});

export type FoundExercise = { phase: Phase; chapter: Chapter; exercise: Exercise; lang: Lang };

const phases = (): Phase[] => (PHASE_ORDER as string[]).map((id) => CURRICULUM[id]).filter(Boolean);

export function findExercise(id: string): FoundExercise | null {
  for (const phase of phases()) {
    for (const chapter of phase.chapters) {
      const exercise = chapter.exercises.find((e) => e.id === id);
      if (exercise) return { phase, chapter, exercise, lang: langKeyFor(phase.id) };
    }
  }
  return null;
}

/** Chemin du fichier de l'exercice, relatif au dossier KyaCode : `<chapitre>/<exercice>.algo|.py`. */
export const exerciseFileName = (f: FoundExercise) =>
  `${f.chapter.id}/${f.exercise.id}.${f.lang === "pseudo" ? "algo" : "py"}`;

export type TreePhase = {
  id: string;
  label: string;
  short: string;
  chapters: { id: string; title: string; unlocked: boolean; done: number; exercises: { id: string; title: string; done: boolean; started: boolean }[] }[];
};

export function treeOf(local: LocalProgress): TreePhase[] {
  return phases().map((phase) => ({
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
  }));
}

export const runCode = (f: FoundExercise, code: string): EngineResult => f.phase.run(code);

export function verdictFor(f: FoundExercise, code: string): CheckResult & { result: EngineResult } {
  const result = runCode(f, code);
  return { ...f.exercise.checker(result, code), result };
}

export function recordPass(local: LocalProgress, id: string, failedBefore: number, now: number): LocalProgress {
  if (local.completed[id]) return local;
  return {
    ...local,
    completed: { ...local.completed, [id]: true },
    completedAt: { ...local.completedAt, [id]: now },
    passAttempts: { ...local.passAttempts, [id]: failedBefore },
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
  };
}
