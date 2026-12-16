import { collections } from "@/lib/cloud/mongo";
import { CUSTOM_LIMITS, gradeCustom } from "@/lib/customExercise";
import { later, sendPush } from "@/lib/cloud/push";
import { rateLimit } from "@/lib/rateLimit";
import { access } from "@/lib/cloud/customs";

// POST { code, check, pasted } : l'élève enregistre son code (check = false) ou le fait corriger (check = true).
// C'est le serveur qui corrige : une réussite ne peut pas être déclarée par le navigateur.

const error = (status: number, message: string) => Response.json({ error: message }, { status });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const a = await access((await context.params).id);
  if (a.status !== 200) return error(a.status, a.status === 423 ? "L’examen n’a pas encore commencé." : "Accès refusé");
  if (a.owner) return error(400, "Tu es l’auteur·rice de cet exercice : essaie-le depuis son éditeur.");
  const body = (await request.json().catch(() => null)) as { code?: unknown; check?: unknown; pasted?: unknown } | null;
  if (!body || typeof body.code !== "string" || body.code.length > CUSTOM_LIMITS.code) return error(400, "Code invalide.");
  const key = `${a.doc._id.toHexString()}:${a.me.toHexString()}`;
  if (body.check === true && !rateLimit(`rendu:${a.me.toHexString()}`, 60, 10 * 60_000)) return error(429, "Trop de vérifications : attends quelques minutes.");

  const { customSubmissions } = collections();
  const prev = await customSubmissions.findOne({ _id: key });
  const now = new Date();
  const graded = body.check === true ? gradeCustom(a.doc, body.code) : null;
  const passed = (prev?.passed ?? false) || !!graded?.passed;
  await customSubmissions.updateOne(
    { _id: key },
    {
      $set: {
        exerciseId: a.doc._id,
        studentId: a.me,
        code: body.code,
        passed,
        passedAt: prev?.passedAt ?? (graded?.passed ? now : null),
        pasted: (prev?.pasted ?? false) || body.pasted === true,
        updatedAt: now,
      },
      $inc: { attempts: graded && !graded.passed ? 1 : 0 },
    },
    { upsert: true },
  );
  if (graded?.passed && !prev?.passed) {
    later(async () => {
      const { users, preferences } = collections();
      const [u, p] = await Promise.all([users.findOne({ _id: a.me }, { projection: { name: 1 } }), preferences.findOne({ _id: a.me }, { projection: { name: 1 } })]);
      await sendPush([a.doc.teacherId], "rendus", { title: "Exercice réussi", body: `${(p?.name as string | undefined) || u?.name || "Un·e élève"} a réussi « ${a.doc.title} ».`, url: `/enseignant/exercices?suivi=${a.doc._id.toHexString()}`, tag: `rendu:${key}` });
    });
  }
  return Response.json({ ok: true, ...(graded ? { passed: graded.passed, results: graded.results } : {}) });
}
