import { userIdFromRequest } from "@/lib/app/requestUser";
import { verifyNewCompletions } from "@/lib/cloud/verifyCompletions";
import { collections } from "@/lib/cloud/mongo";
import { isPlainObject, validatePreferences, validateProgress } from "@/lib/cloud/shape";

// The signed-in learner's own data: GET to pull it, PUT to save it. A user can only ever reach
// their own documents — the id comes from the session cookie (or the VS Code extension's device
// token), never from the request body.

const MAX_BODY_BYTES = 1_000_000;

const error = (status: number, message: string, extra?: object) =>
  Response.json({ error: message, ...extra }, { status });

export async function GET(request: Request) {
  const userId = await userIdFromRequest(request);
  if (!userId) return error(401, "Non connecté");

  const { users, progress, preferences } = collections();
  const [user, progressDoc, preferencesDoc] = await Promise.all([
    users.findOne({ _id: userId }, { projection: { role: 1, classId: 1, name: 1, email: 1 } }),
    progress.findOne({ _id: userId }, { projection: { _id: 0, updatedAt: 0 } }),
    preferences.findOne({ _id: userId }, { projection: { _id: 0, updatedAt: 0 } }),
  ]);

  return Response.json({
    id: userId.toHexString(),
    role: user?.role ?? "student",
    classId: user?.classId?.toHexString() ?? null,
    name: user?.name ?? null,
    email: user?.email ?? null,
    progress: progressDoc,
    preferences: preferencesDoc,
  });
}

export async function PUT(request: Request) {
  const userId = await userIdFromRequest(request);
  if (!userId) return error(401, "Non connecté");

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return error(413, "Données trop volumineuses");

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return error(400, "JSON invalide");
  }
  if (!isPlainObject(body)) return error(400, "Format invalide");

  const { progress, preferences } = collections();
  const updatedAt = new Date();
  const writes: Promise<unknown>[] = [];

  let rejected: string[] = [];
  if (body.progress !== undefined) {
    const result = validateProgress(body.progress);
    if (!result.ok) return error(400, "Champ invalide", { field: `progress.${result.field}` });
    // Une nouvelle réussite n'est gardée que si le code enregistré passe le correcteur du cours.
    let value = result.value as Record<string, unknown>;
    if (value.completed !== undefined) {
      const saved = await progress.findOne({ _id: userId }, { projection: { completed: 1, code: 1 } });
      const checked = verifyNewCompletions(value, (saved?.completed ?? {}) as Record<string, unknown>, (saved?.code ?? {}) as Record<string, unknown>);
      value = checked.progress;
      rejected = checked.rejected;
    }
    writes.push(progress.updateOne({ _id: userId }, { $set: { ...value, updatedAt } }, { upsert: true }));
  }

  if (body.preferences !== undefined) {
    const result = validatePreferences(body.preferences);
    if (!result.ok) return error(400, "Champ invalide", { field: `preferences.${result.field}` });
    writes.push(preferences.updateOne({ _id: userId }, { $set: { ...result.value, updatedAt } }, { upsert: true }));
  }

  await Promise.all(writes);
  return Response.json({ ok: true, updatedAt: updatedAt.toISOString(), ...(rejected.length ? { rejected } : {}) });
}
