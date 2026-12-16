import { ObjectId } from "mongodb";
import { currentUserId } from "@/lib/app/requestUser";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";
import { classForTeacher } from "@/lib/cloud/live";
import { devoirExercises } from "@/lib/devoirs";
import { customTitles, exerciseLabel } from "@/lib/cloud/customs";
import { studentIds, studentRows } from "@/lib/cloud/suivi";

// GET /api/devoirs/[id]/suivi : le tableau élèves × exercices d'un devoir (réussi / essayé / pas fait,
// réussi en retard). Propriétaire de la classe ou admin (rôle relu en base).

const error = (status: number, message: string) => Response.json({ error: message }, { status });
const MESSAGES = { 400: "ID invalide", 401: "Non connecté", 403: "Accès refusé", 404: "Classe introuvable" } as const;

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!cloudEnabled) return error(404, "Comptes désactivés");
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return error(400, "ID de devoir invalide");
  const { devoirs } = collections();
  const devoir = await devoirs.findOne({ _id: new ObjectId(id) });
  if (!devoir) return error(404, "Devoir introuvable");
  const cls = await classForTeacher((await currentUserId()) ?? undefined, devoir.classId.toHexString());
  if (typeof cls === "number") return error(cls, MESSAGES[cls]);

  const exIds = devoirExercises(devoir);
  const [titles, students] = await Promise.all([customTitles(exIds), studentRows(studentIds(cls), devoir)]);
  return Response.json(
    {
      devoir: { id, title: devoir.title, dueDate: devoir.dueDate?.toISOString() ?? null },
      exercises: exIds.map((x) => exerciseLabel(x, titles)),
      students,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
