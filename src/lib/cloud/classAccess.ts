import { currentUserId } from "@/lib/app/requestUser";
import { ObjectId } from "mongodb";
import { cloudEnabled } from "./config";
import { collections, type ClassDoc } from "./mongo";

// Qui peut entrer dans une classe : le ou la prof propriétaire, un·e admin, ou un·e élève membre.
// Rôle relu en base (jamais dans la session).

export type ClassViewer = { me: ObjectId; role: "student" | "teacher" | "admin"; cls: ClassDoc; staff: boolean; name: string };

export async function classViewer(classId: string): Promise<ClassViewer | number> {
  if (!cloudEnabled) return 404;
  const id = await currentUserId(); // session du site ou jeton d'appli
  if (!id || !ObjectId.isValid(id)) return 401;
  if (!ObjectId.isValid(classId)) return 400;
  const me = new ObjectId(id);
  const { classes, users, preferences } = collections();
  const [cls, user, pref] = await Promise.all([
    classes.findOne({ _id: new ObjectId(classId) }),
    users.findOne({ _id: me }, { projection: { role: 1, classId: 1, name: 1 } }),
    preferences.findOne({ _id: me }, { projection: { name: 1 } }),
  ]);
  if (!cls) return 404;
  const role = user?.role === "admin" || user?.role === "teacher" ? user.role : "student";
  const owner = cls.teacherId.equals(me);
  const member = (cls.members ?? []).some((m) => m.userId.equals(me)) || !!user?.classId?.equals(cls._id);
  if (!(role === "admin" || owner || (role === "student" && member))) return 403;
  const name = (pref?.name as string | undefined) || user?.name || (role === "student" ? "Élève" : "Prof");
  return { me, role, cls, staff: role === "admin" || owner, name };
}

export const CLASS_ERRORS: Record<number, string> = { 400: "Classe invalide", 401: "Non connecté", 403: "Accès refusé", 404: "Classe introuvable" };
