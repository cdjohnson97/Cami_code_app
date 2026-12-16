import type { ObjectId } from "mongodb";
import { collections, type ClassDoc, type DevoirDoc } from "./mongo";
import { customStates } from "./customs";
import { devoirExercises, devoirRow, type DevoirRow } from "@/lib/devoirs";

export type StudentRow = DevoirRow & { id: string; name: string; attempts: Record<string, number>; passedAt: Record<string, number | null> };
export const studentIds = (cls: Pick<ClassDoc, "members">): ObjectId[] => (cls.members ?? []).filter((m) => m.role === "student").map((m) => m.userId);

/** Le travail de chaque élève sur un devoir, par ordre alphabétique (réussi / essayé / pas fait, retard, aide). */
export async function studentRows(ids: ObjectId[], d: Pick<DevoirDoc, "exerciseId" | "exerciseIds" | "dueDate" | "startAt" | "endAt">): Promise<StudentRow[]> {
  if (!ids.length) return [];
  const { users, progress, preferences } = collections();
  const exIds = devoirExercises(d);
  const [u, prog, pref, custom] = await Promise.all([
    users.find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray(),
    progress.find({ _id: { $in: ids } }, { projection: { completed: 1, completedAt: 1, code: 1, usedSolution: 1, usedPaste: 1 } }).toArray(),
    preferences.find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray(),
    customStates(exIds, ids),
  ]);
  return u
    .map((doc) => {
      const id = doc._id.toHexString();
      const mine = custom.get(id) ?? {};
      const p = prog.find((x) => x._id.equals(doc._id)) as Parameters<typeof devoirRow>[0];
      return {
        id,
        name: (pref.find((x) => x._id.equals(doc._id))?.name as string | undefined) || doc.name || "Élève",
        attempts: Object.fromEntries(Object.entries(mine).map(([k, v]) => [k, v.attempts ?? 0])),
        passedAt: Object.fromEntries(exIds.map((x) => [x, mine[x]?.passedAt ?? p?.completedAt?.[x] ?? null])),
        ...devoirRow(p, exIds, d.dueDate?.getTime() ?? null, { startAt: d.startAt?.getTime() ?? null, endAt: d.endAt?.getTime() ?? null }, mine),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
}
