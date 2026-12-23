import { ObjectId } from "mongodb";
import { collections } from "@/lib/cloud/mongo";
import { userIdFromRequest } from "@/lib/app/requestUser";
import { notify } from "@/lib/cloud/push";
import { NOTE_MAX, cleanReply } from "@/lib/liveNotes";
import { rateLimit } from "@/lib/rateLimit";

// POST { text } : l'élève répond au commentaire de son ou sa prof (site, applis ou VS Code). Une seule réponse
// par commentaire, qui le marque aussi comme lu. Seul·e l'élève à qui le mot est adressé peut répondre.

const error = (status: number, message: string) => Response.json({ error: message }, { status });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const me = await userIdFromRequest(request);
  if (!me) return error(401, "Non connecté");
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return error(400, "ID invalide");
  if (!rateLimit(`reponse:${me.toHexString()}`, 30, 10 * 60_000)) return error(429, "Trop de réponses d’un coup, attends un peu");
  const text = cleanReply(await request.json().catch(() => null));
  if (!text) return error(400, `Écris une réponse de ${NOTE_MAX} caractères au plus`);

  const { liveNotes, users, preferences } = collections();
  const mine = { _id: new ObjectId(id), studentId: me };
  const note = await liveNotes.findOne(mine);
  if (!note) return error(404, "Commentaire introuvable");
  const now = new Date();
  // « reply: null » trouve aussi un champ absent : deux envois en même temps ne gardent que le premier.
  const saved = await liveNotes.updateOne({ ...mine, reply: null as never }, { $set: { reply: { text, at: now }, readAt: note.readAt ?? now } });
  if (!saved.matchedCount) {
    // Même texte : l'appareil a renvoyé une réponse déjà arrivée (réseau coupé juste après).
    const kept = (await liveNotes.findOne(mine))?.reply;
    return kept?.text === text ? Response.json({ reply: { text, at: kept.at.getTime() } }) : error(409, "Tu as déjà répondu à ce commentaire");
  }
  const [p, u] = await Promise.all([preferences.findOne({ _id: me }, { projection: { name: 1 } }), users.findOne({ _id: me }, { projection: { name: 1 } })]);
  notify([note.teacherId], "reponses", {
    title: `${p?.name || u?.name || "Un·e élève"} t’a répondu`,
    body: text,
    url: `/enseignant/classes/${note.classId.toHexString()}?eleve=${me.toHexString()}&exercice=${encodeURIComponent(note.exerciseId)}`,
    tag: `reponse:${id}`,
  });
  return Response.json({ reply: { text, at: now.getTime() } }, { status: 201 });
}
