import { ObjectId } from "mongodb";
import { currentUserId } from "@/lib/app/requestUser";
import { collections } from "@/lib/cloud/mongo";

// GET /api/avatars/[id] : la photo de profil d'une personne, pour elle-même, sa classe (élèves et prof) ou un admin.
// Sans photo (ou sans droit), une image vide et transparente : l'initiale dessinée dessous reste visible, et la
// page n'a ni erreur ni liste « qui a une photo » à gérer. `?vide=0` répond 404 à la place (extension VS Code).

const EMPTY = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const me = await currentUserId();
  if (!me) return Response.json({ error: "Non connecté" }, { status: 401 });
  const headers = { "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff", Vary: "Cookie, Authorization" };
  const doc = ObjectId.isValid(id) && (await canSee(new ObjectId(me), new ObjectId(id))) ? await collections().avatars.findOne({ _id: new ObjectId(id) }) : null;
  if (doc) return new Response(new Uint8Array(doc.data.buffer), { headers: { ...headers, "Content-Type": doc.mime } });
  if (new URL(request.url).searchParams.get("vide") === "0") return Response.json({ error: "Pas de photo" }, { status: 404 });
  return new Response(new Uint8Array(EMPTY), { headers: { ...headers, "Content-Type": "image/gif" } });
}

async function canSee(me: ObjectId, who: ObjectId): Promise<boolean> {
  if (me.equals(who)) return true;
  const { users, classes } = collections();
  const [user, target] = await Promise.all([
    users.findOne({ _id: me }, { projection: { role: 1, classId: 1 } }),
    users.findOne({ _id: who }, { projection: { classId: 1 } }),
  ]);
  if (user?.role === "admin") return true;
  // Une classe où les deux sont, comme prof ou comme élève.
  const inClass = (id: ObjectId, classId?: ObjectId) => ({ $or: [{ teacherId: id }, { "members.userId": id }, ...(classId ? [{ _id: classId }] : [])] });
  return !!(await classes.findOne({ $and: [inClass(me, user?.classId), inClass(who, target?.classId)] }, { projection: { _id: 1 } }));
}
