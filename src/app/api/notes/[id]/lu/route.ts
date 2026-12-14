import { ObjectId } from "mongodb";
import { collections } from "@/lib/cloud/mongo";
import { userIdFromRequest } from "@/lib/app/requestUser";

// POST : l'élève a lu le commentaire (« Compris ! » sur le site ou dans VS Code). Session ou jeton d'appareil.
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const me = await userIdFromRequest(request);
  if (!me) return Response.json({ error: "Non connecté" }, { status: 401 });
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return Response.json({ error: "ID invalide" }, { status: 400 });
  await collections().liveNotes.updateOne({ _id: new ObjectId(id), studentId: me, readAt: null }, { $set: { readAt: new Date() } });
  return Response.json({ ok: true });
}
