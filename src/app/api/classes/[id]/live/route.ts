import { ObjectId } from "mongodb";
import { currentUserId } from "@/lib/app/requestUser";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";
import { liveBoard } from "@/lib/classLive";

// GET /api/classes/[id]/live : l'onglet « En direct » (propriétaire de la classe ou admin, rôle relu en base).
// Session du site ou jeton d’appareil : la vue « Mes élèves en direct » de VS Code lit la même route.

const error = (status: number, message: string) => Response.json({ error: message }, { status });

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!cloudEnabled) return error(404, "Comptes désactivés");
  const me = await currentUserId();
  if (!me || !ObjectId.isValid(me)) return error(401, "Non connecté");
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return error(400, "ID de classe invalide");

  const { users, classes, progress, preferences } = collections();
  const [cls, viewer] = await Promise.all([
    classes.findOne({ _id: new ObjectId(id) }, { projection: { teacherId: 1, members: 1 } }),
    users.findOne({ _id: new ObjectId(me) }, { projection: { role: 1 } }),
  ]);
  if (!cls) return error(404, "Classe introuvable");
  if (viewer?.role !== "admin" && cls.teacherId.toHexString() !== me) return error(403, "Accès refusé");

  const ids = (cls.members ?? []).filter((m) => m.role === "student").map((m) => m.userId);
  const [docs, progs, prefs] = await Promise.all([
    users.find({ _id: { $in: ids } }, { projection: { name: 1, live: 1 } }).toArray(),
    progress.find({ _id: { $in: ids } }, { projection: { completed: 1 } }).toArray(),
    preferences.find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray(),
  ]);
  const done = new Map(progs.map((p) => [p._id.toHexString(), (p.completed ?? {}) as Record<string, boolean>]));
  const names = new Map(prefs.map((p) => [p._id.toHexString(), p.name]));
  const now = Date.now();
  const students = liveBoard(
    docs.map((u) => {
      const sid = u._id.toHexString();
      return { id: sid, name: names.get(sid) || u.name || "Élève", live: u.live ?? null, completed: done.get(sid) ?? {} };
    }),
    now,
  );
  return Response.json({ now, students }, { headers: { "cache-control": "no-store" } });
}
