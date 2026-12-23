import { collections } from "@/lib/cloud/mongo";
import { replyView } from "@/lib/liveNotes";
import { cleanCustomExercise } from "@/lib/customExercise";
import { access, publicView } from "@/lib/cloud/customs";

// GET    : le ou la prof propriétaire voit tout ; un·e élève, seulement si l'exercice est dans un devoir
//          de sa classe (et que l'examen a commencé), sans la solution ni les tests cachés, avec son travail.
// PUT    : modifier (propriétaire). DELETE : supprimer (propriétaire, pas s'il est dans un devoir).

const error = (status: number, message: string) => Response.json({ error: message }, { status });

const MESSAGES: Record<number, string> = { 400: "Exercice invalide", 401: "Non connecté", 403: "Accès refusé", 404: "Exercice introuvable", 423: "L’examen n’a pas encore commencé" };

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const a = await access((await context.params).id);
  if (a.status !== 200) return error(a.status, "when" in a && a.when ? `${MESSAGES[423]} : ${a.when}.` : MESSAGES[a.status]);
  if (a.owner) return Response.json({ owner: true, exercise: { ...publicView(a.doc), solution: a.doc.solution, tests: a.doc.tests } }, { headers: { "cache-control": "no-store" } });
  const sub = await collections().customSubmissions.findOne({ _id: `${a.doc._id.toHexString()}:${a.me.toHexString()}` });
  // Les mots du ou de la prof sur ce travail ; les ouvrir les marque comme lus.
  const { liveNotes } = collections();
  const notes = await liveNotes.find({ studentId: a.me, exerciseId: a.id }).sort({ createdAt: 1 }).limit(60).toArray();
  if (notes.some((n) => !n.readAt)) await liveNotes.updateMany({ studentId: a.me, exerciseId: a.id, readAt: null }, { $set: { readAt: new Date() } });
  return Response.json(
    { comments: notes.map((n) => ({ id: n._id.toHexString(), line: n.line, text: n.text, at: n.createdAt.getTime(), teacherId: n.teacherId.toHexString(), isNew: !n.readAt, reply: replyView(n.reply) })), owner: false, exercise: publicView(a.doc), work: sub ? { code: sub.code, passed: sub.passed, attempts: sub.attempts } : null },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const a = await access((await context.params).id);
  if (a.status !== 200 || !a.owner) return error(a.status === 200 ? 403 : a.status, MESSAGES[a.status === 200 ? 403 : a.status]);
  const parsed = cleanCustomExercise(await request.json().catch(() => null));
  if (!parsed.ok) return error(400, parsed.error);
  await collections().customExercises.updateOne({ _id: a.doc._id }, { $set: { ...parsed.value, updatedAt: new Date() } });
  return Response.json({ ok: true });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const a = await access((await context.params).id);
  if (a.status !== 200 || !a.owner) return error(a.status === 200 ? 403 : a.status, MESSAGES[a.status === 200 ? 403 : a.status]);
  const { devoirs, customExercises, customSubmissions } = collections();
  if (await devoirs.countDocuments({ exerciseIds: a.id }, { limit: 1 })) return error(409, "Cet exercice est dans un devoir : supprime d’abord le devoir.");
  await customExercises.deleteOne({ _id: a.doc._id });
  await customSubmissions.deleteMany({ exerciseId: a.doc._id });
  return Response.json({ ok: true });
}
