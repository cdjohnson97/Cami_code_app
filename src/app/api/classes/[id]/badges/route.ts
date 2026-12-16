import { ObjectId } from "mongodb";
import { auth } from "@/auth";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";
import { notify } from "@/lib/cloud/push";

const error = (status: number, message: string) => Response.json({ error: message }, { status });

async function currentUser() {
  if (!cloudEnabled) return null;
  const session = await auth();
  const id = session?.user?.id;
  return id && ObjectId.isValid(id) ? new ObjectId(id) : null;
}

// GET /api/classes/[id]/badges — badges d'une classe
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const userId = await currentUser();
  if (!userId) return error(401, "Non connecté");

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return error(400, "ID de classe invalide");

  const { users, classes, classBadges } = collections();
  const cls = await classes.findOne({ _id: new ObjectId(id) });
  if (!cls) return error(404, "Classe introuvable");

  const me = await users.findOne({ _id: userId }, { projection: { role: 1, classId: 1 } });
  const role = me?.role ?? "student";

  if (role !== "admin" && cls.teacherId.toHexString() !== userId.toHexString() && me?.classId?.toHexString() !== id) {
    return error(403, "Accès refusé");
  }

  const docs = await classBadges.find({ classId: new ObjectId(id) }).sort({ createdAt: -1 }).toArray();
  return Response.json({
    badges: docs.map((b) => ({
      id: b._id.toHexString(),
      name: b.name,
      description: b.description,
      icon: b.icon,
      createdBy: b.createdBy.toHexString(),
      createdAt: b.createdAt.toISOString(),
      // Le ou la prof voit à qui le badge a été décerné ; l'élève voit seulement s'il l'a reçu.
      ...(role === "admin" || cls.teacherId.equals(userId)
        ? { awardedTo: (b.awards ?? []).map((x) => x.userId.toHexString()) }
        : { mine: (b.awards ?? []).some((x) => x.userId.equals(userId)), awardedCount: (b.awards ?? []).length }),
    })),
  });
}

// POST /api/classes/[id]/badges — créer un badge de classe (enseignant/admin)
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const userId = await currentUser();
  if (!userId) return error(401, "Non connecté");

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return error(400, "ID de classe invalide");

  const { users, classes, classBadges } = collections();
  const me = await users.findOne({ _id: userId }, { projection: { role: 1 } });
  const role = me?.role ?? "student";
  const cls = await classes.findOne({ _id: new ObjectId(id) });
  if (!cls) return error(404, "Classe introuvable");
  if (role !== "admin" && cls.teacherId.toHexString() !== userId.toHexString()) {
    return error(403, "Vous n'êtes pas l'enseignant de cette classe");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error(400, "JSON invalide");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return error(400, "Format invalide");

  const { name, description, icon } = body as { name: string; description: string; icon: string };
  if (!name || !description || !icon) return error(400, "Nom, description et icône requis");

  const now = new Date();
  const inserted = await classBadges.insertOne({
    _id: new ObjectId(),
    classId: new ObjectId(id),
    name,
    description,
    icon,
    createdBy: userId,
    createdAt: now,
  });

  return Response.json({
    ok: true,
    badge: {
      id: inserted.insertedId.toHexString(),
      name,
      description,
      icon,
      createdBy: userId.toHexString(),
      createdAt: now.toISOString(),
    },
  });
}

// PATCH /api/classes/[id]/badges { badgeId, studentId, award } : décerner (ou retirer) un badge à un·e élève de la classe.
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await currentUser();
  if (!userId) return error(401, "Non connecté");
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return error(400, "ID de classe invalide");
  const { users, classes, classBadges } = collections();
  const [me, cls] = await Promise.all([users.findOne({ _id: userId }, { projection: { role: 1 } }), classes.findOne({ _id: new ObjectId(id) })]);
  if (!cls) return error(404, "Classe introuvable");
  if (me?.role !== "admin" && !cls.teacherId.equals(userId)) return error(403, "Vous n'êtes pas l'enseignant de cette classe");
  const body = (await request.json().catch(() => null)) as { badgeId?: unknown; studentId?: unknown; award?: unknown } | null;
  if (typeof body?.badgeId !== "string" || !ObjectId.isValid(body.badgeId) || typeof body.studentId !== "string" || !ObjectId.isValid(body.studentId))
    return error(400, "Badge ou élève invalide");
  const student = new ObjectId(body.studentId);
  if (!(cls.members ?? []).some((m) => m.role === "student" && m.userId.equals(student))) return error(400, "Cet élève n'est pas dans la classe");
  const filter = { _id: new ObjectId(body.badgeId), classId: cls._id };
  if (body.award === false) await classBadges.updateOne(filter, { $pull: { awards: { userId: student } } });
  else {
    const r = await classBadges.updateOne({ ...filter, "awards.userId": { $ne: student } }, { $push: { awards: { userId: student, at: new Date() } } });
    if (!r.matchedCount && !(await classBadges.findOne(filter, { projection: { _id: 1 } }))) return error(404, "Badge introuvable");
    if (r.modifiedCount) {
      const badge = await classBadges.findOne(filter, { projection: { name: 1, icon: 1 } });
      notify([student], "badges", { title: "Tu as reçu un badge !", body: `${badge?.icon ?? ""} ${badge?.name ?? ""}`.trim(), url: "/eleve/badges", tag: `badge:${body.badgeId}` });
    }
  }
  return Response.json({ ok: true });
}

// DELETE /api/classes/[id]/badges?badge=<id> : supprimer un badge (prof propriétaire ou admin).
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await currentUser();
  if (!userId) return error(401, "Non connecté");
  const { id } = await context.params;
  const badge = new URL(request.url).searchParams.get("badge");
  if (!ObjectId.isValid(id) || !badge || !ObjectId.isValid(badge)) return error(400, "Badge invalide");
  const { users, classes, classBadges } = collections();
  const [me, cls] = await Promise.all([users.findOne({ _id: userId }, { projection: { role: 1 } }), classes.findOne({ _id: new ObjectId(id) })]);
  if (!cls) return error(404, "Classe introuvable");
  if (me?.role !== "admin" && !cls.teacherId.equals(userId)) return error(403, "Vous n'êtes pas l'enseignant de cette classe");
  await classBadges.deleteOne({ _id: new ObjectId(badge), classId: cls._id });
  return Response.json({ ok: true });
}

