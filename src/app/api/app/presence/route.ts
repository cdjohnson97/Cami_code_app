import { ObjectId } from "mongodb";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";
import { currentUserId } from "@/lib/app/requestUser";
import { bearerToken, verifyAppToken } from "@/lib/app/token";
import { cleanExerciseId, presenceView } from "@/lib/app/presence";
import { rateLimit } from "@/lib/rateLimit";
import { notesFor, recordBeat } from "@/lib/cloud/live";

// POST (extension VS Code, jeton d'appareil) : « je suis là, sur cet exercice ».
// GET (site, ou une appli avec son jeton) : où en est l'élève dans VS Code, pour l'afficher.

const off = () => Response.json({ error: "Comptes désactivés" }, { status: 404 });

export async function POST(request: Request) {
  if (!cloudEnabled) return off();
  const bearer = bearerToken(request);
  const id = bearer ? await verifyAppToken(bearer, process.env.AUTH_SECRET ?? "") : null;
  if (!id || !ObjectId.isValid(id)) return Response.json({ error: "Non connecté" }, { status: 401 });
  if (!rateLimit(`presence:${id}`, 30, 10 * 60_000)) return Response.json({ error: "Trop d'appels" }, { status: 429 });
  let exerciseId: string | null = null;
  let fails = 0;
  try {
    const body = await request.json();
    exerciseId = cleanExerciseId(body?.exerciseId);
    fails = typeof body?.fails === "number" && Number.isFinite(body.fails) ? Math.min(999, Math.max(0, body.fails)) : 0;
  } catch {
    // corps vide : un simple signe de vie
  }
  await collections().users.updateOne({ _id: new ObjectId(id) }, { $set: { vscode: { seenAt: new Date(), exerciseId } } });
  const inClass = await recordBeat(new ObjectId(id), { exerciseId, fails, via: "vscode" });
  return Response.json({ ok: true, notes: inClass ? await notesFor(new ObjectId(id)) : [] });
}

export async function GET() {
  if (!cloudEnabled) return off();
  const id = await currentUserId();
  if (!id) return Response.json({ error: "Non connecté" }, { status: 401 });
  const user = await collections().users.findOne({ _id: new ObjectId(id) }, { projection: { vscode: 1 } });
  const v = user?.vscode;
  return Response.json(
    { vscode: presenceView(v ? { seenAt: v.seenAt.getTime(), exerciseId: v.exerciseId } : null, Date.now()) },
    { headers: { "cache-control": "no-store" } },
  );
}
