import { currentUserId } from "@/lib/app/requestUser";
import { ObjectId } from "mongodb";
import { cloudEnabled } from "@/lib/cloud/config";
import { notesFor, recordBeat } from "@/lib/cloud/live";
import { checkDeadlines } from "@/lib/cloud/deadlines";
import { cleanExerciseId } from "@/lib/app/presence";
import { rateLimit } from "@/lib/rateLimit";

// POST { exerciseId, fails } : signe de vie du site (toutes les 30 s, voir LiveBeat), pour l'onglet
// « En direct » de la classe. Rien n'est écrit si l'élève n'a pas de classe. Réponse : { ok, notes }
// (commentaires du prof non lus, lib/liveNotes.ts).

export async function POST(request: Request) {
  if (!cloudEnabled) return Response.json({ error: "Comptes désactivés" }, { status: 404 });
  const id = await currentUserId(); // session du site ou jeton d'appli
  if (!id || !ObjectId.isValid(id)) return Response.json({ error: "Non connecté" }, { status: 401 });
  if (!rateLimit(`beat:${id}`, 20, 5 * 60_000)) return Response.json({ error: "Trop d'appels" }, { status: 429 });
  let body: { exerciseId?: unknown; fails?: unknown } = {};
  try {
    body = (await request.json()) ?? {};
  } catch {
    // corps vide
  }
  const fails = typeof body.fails === "number" && Number.isFinite(body.fails) ? Math.min(999, Math.max(0, body.fails)) : 0;
  checkDeadlines();
  const user = new ObjectId(id);
  const saved = await recordBeat(user, { exerciseId: cleanExerciseId(body.exerciseId), fails, via: "web" });
  // Les commentaires du prof en attente voyagent dans la réponse : pas d'interrogation en plus.
  return Response.json({ ok: saved, notes: saved ? await notesFor(user) : [] });
}
