import { ObjectId } from "mongodb";
import { auth } from "@/auth";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";
import { classForTeacher } from "@/lib/cloud/live";
import { devoirExercises, devoirRow } from "@/lib/devoirs";
import { customStates, customTitles, exerciseLabel } from "@/lib/cloud/customs";

// GET /api/devoirs/[id]/suivi : le tableau élèves × exercices d'un devoir (réussi / essayé / pas fait,
// réussi en retard). Propriétaire de la classe ou admin (rôle relu en base).

const error = (status: number, message: string) => Response.json({ error: message }, { status });
const MESSAGES = { 400: "ID invalide", 401: "Non connecté", 403: "Accès refusé", 404: "Classe introuvable" } as const;

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!cloudEnabled) return error(404, "Comptes désactivés");
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return error(400, "ID de devoir invalide");
  const { devoirs, users, progress, preferences } = collections();
  const devoir = await devoirs.findOne({ _id: new ObjectId(id) });
  if (!devoir) return error(404, "Devoir introuvable");
  const cls = await classForTeacher((await auth())?.user?.id, devoir.classId.toHexString());
  if (typeof cls === "number") return error(cls, MESSAGES[cls]);

  const ids = (cls.members ?? []).filter((m) => m.role === "student").map((m) => m.userId);
  const [u, prog, pref] = await Promise.all([
    users.find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray(),
    progress.find({ _id: { $in: ids } }, { projection: { completed: 1, completedAt: 1, code: 1, usedSolution: 1, usedPaste: 1 } }).toArray(),
    preferences.find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray(),
  ]);
  const exIds = devoirExercises(devoir);
  const due = devoir.dueDate?.getTime() ?? null;
  const [titles, custom] = await Promise.all([customTitles(exIds), customStates(exIds, ids)]);
  const students = u
    .map((doc) => {
      const sid = doc._id.toHexString();
      const p = prog.find((x) => x._id.equals(doc._id));
      const name = pref.find((x) => x._id.equals(doc._id))?.name || doc.name || "Élève";
      return { id: sid, name, ...devoirRow(p as Parameters<typeof devoirRow>[0], exIds, due, { startAt: devoir.startAt?.getTime() ?? null, endAt: devoir.endAt?.getTime() ?? null }, custom.get(sid) ?? {}) };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  return Response.json(
    {
      devoir: { id, title: devoir.title, dueDate: devoir.dueDate?.toISOString() ?? null },
      exercises: exIds.map((x) => exerciseLabel(x, titles)),
      students,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
