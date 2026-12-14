import { ObjectId } from "mongodb";
import { collections } from "@/lib/cloud/mongo";
import { cleanCustomExercise } from "@/lib/customExercise";
import { teacherId } from "@/lib/cloud/customs";

// GET  /api/exercices-profs : les exercices écrits par l'enseignant·e connecté·e.
// POST /api/exercices-profs : en créer un (la solution doit passer tous les tests). Rôle relu en base.

const error = (status: number, message: string) => Response.json({ error: message }, { status });
const MAX_PER_TEACHER = 300;

export async function GET() {
  const me = await teacherId();
  if (typeof me === "number") return error(me, "Réservé aux enseignant·e·s");
  const docs = await collections().customExercises.find({ teacherId: me }).sort({ updatedAt: -1 }).toArray();
  return Response.json(
    { exercises: docs.map((d) => ({ id: `custom:${d._id.toHexString()}`, title: d.title, instr: d.instr, lang: d.lang, starter: d.starter, solution: d.solution, tests: d.tests, updatedAt: d.updatedAt.toISOString() })) },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const me = await teacherId();
  if (typeof me === "number") return error(me, "Réservé aux enseignant·e·s");
  const parsed = cleanCustomExercise(await request.json().catch(() => null));
  if (!parsed.ok) return error(400, parsed.error);
  const { customExercises } = collections();
  if ((await customExercises.countDocuments({ teacherId: me })) >= MAX_PER_TEACHER) return error(400, `${MAX_PER_TEACHER} exercices au plus.`);
  const now = new Date();
  const _id = new ObjectId();
  await customExercises.insertOne({ _id, teacherId: me, ...parsed.value, createdAt: now, updatedAt: now });
  return Response.json({ ok: true, id: `custom:${_id.toHexString()}` });
}
