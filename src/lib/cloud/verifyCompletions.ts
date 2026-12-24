import { CURRICULUM, PHASE_ORDER } from "@/lib/curriculum";
import type { Exercise, Phase } from "@/lib/types";
import { findMission, MAX_SESSION, playMission, unpackLines } from "@/lib/git/course";
import { findDataMission, judgeData, MAX_DATA } from "@/lib/data/course";
import { findGameMission, judgeGame, MAX_GAME } from "@/lib/jeux/course";
import { findHtmlMission, judgeHtml, MAX_HTML } from "@/lib/html/course";
import { findDockerMission } from "@/lib/docker/course";
import { findLinuxMission, MAX_LINUX, playLinux } from "@/lib/linux/course";
import { findProExercise, judgePro, MAX_PRO } from "@/lib/pro/course";
import { findProtectionMission, judgeProtection, MAX_PROTECTION } from "@/lib/protection/course";
import { findSqlMission, judgeSql, MAX_SQL } from "@/lib/sql/course";

// Contre la triche : le site et l'extension VS Code disent au serveur « exercice réussi ». Avant de le
// croire, le serveur relance le correcteur du cours sur le code enregistré. Seules les NOUVELLES réussites
// (absentes du compte) sont revérifiées : les anciennes l'ont déjà été, et ça reste rapide.

let index: Map<string, { exercise: Exercise; phase: Phase }> | null = null;
function exerciseById(id: string) {
  if (!index) {
    index = new Map();
    for (const pid of PHASE_ORDER as string[]) {
      const phase = CURRICULUM[pid];
      for (const ch of phase?.chapters ?? []) for (const exercise of ch.exercises) index.set(exercise.id, { exercise, phase });
    }
  }
  return index.get(id);
}

function passes(id: string, code: unknown): boolean {
  // Une mission du parcours Git : on rejoue les commandes tapées.
  const mission = findMission(id);
  if (mission) return typeof code === "string" && code.length <= MAX_SESSION && playMission(mission, unpackLines(code)).done;
  const sql = findSqlMission(id);
  if (sql) return typeof code === "string" && code.length <= MAX_SQL && judgeSql(sql, code).ok;
  const html = findHtmlMission(id);
  if (html) return typeof code === "string" && code.length <= MAX_HTML && judgeHtml(html, code).ok;
  const data = findDataMission(id);
  if (data) return typeof code === "string" && code.length <= MAX_DATA && judgeData(data, code).ok;
  const game = findGameMission(id);
  if (game) return typeof code === "string" && code.length <= MAX_GAME && judgeGame(game, code).ok;
  const protection = findProtectionMission(id);
  if (protection) return typeof code === "string" && code.length <= MAX_PROTECTION && judgeProtection(protection, code).ok;
  const linux = findLinuxMission(id) ?? findDockerMission(id);
  if (linux) return typeof code === "string" && code.length <= MAX_LINUX && playLinux(linux, unpackLines(code)).done;
  const pro = findProExercise(id);
  if (pro) return typeof code === "string" && code.length <= MAX_PRO && judgePro(pro, code).ok;
  const found = exerciseById(id);
  if (!found || typeof code !== "string") return false;
  try {
    return found.exercise.checker(found.phase.run(code), code).pass === true;
  } catch {
    return false;
  }
}

type Progress = Record<string, unknown>;
const asMap = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function verifyNewCompletions(
  progress: Progress,
  savedCompleted: Record<string, unknown>,
  savedCode: Record<string, unknown> = {},
): { progress: Progress; rejected: string[] } {
  if (progress.completed === undefined) return { progress, rejected: [] };
  const code = { ...savedCode, ...asMap(progress.code) };
  const rejected = Object.entries(asMap(progress.completed))
    .filter(([id, done]) => done === true && savedCompleted[id] !== true && !passes(id, code[id]))
    .map(([id]) => id);
  if (!rejected.length) return { progress, rejected };

  const without = (v: unknown) => Object.fromEntries(Object.entries(asMap(v)).filter(([id]) => !rejected.includes(id)));
  const next: Progress = { ...progress, completed: without(progress.completed) };
  for (const key of ["completedAt", "passAttempts"] as const) if (progress[key] !== undefined) next[key] = without(progress[key]);
  return { progress: next, rejected };
}
