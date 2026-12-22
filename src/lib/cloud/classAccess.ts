import { currentUserId } from "@/lib/app/requestUser";
import { ObjectId } from "mongodb";
import { chatKey, privateKey } from "@/lib/classNews";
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

/** Une discussion : celle de toute la classe (`studentId` null), ou les messages privés d'un·e élève avec le ou la prof. */
export type Room = { studentId: ObjectId | null; key: string };

/**
 * Le droit d'ouvrir une discussion. `eleve` absent = la classe entière. Sinon, des messages privés : seulement cet·te
 * élève et le ou la prof de la classe. Ni les autres élèves, ni un admin qui n'est pas le ou la prof.
 */
export function chatRoom(v: ClassViewer, eleve: string | null): Room | number {
  const classId = v.cls._id.toHexString();
  if (eleve === null) return { studentId: null, key: chatKey(classId) };
  if (!ObjectId.isValid(eleve)) return 400;
  const studentId = new ObjectId(eleve);
  const self = v.role === "student" && studentId.equals(v.me);
  const teacher = v.cls.teacherId.equals(v.me) && (v.cls.members ?? []).some((m) => m.role === "student" && m.userId.equals(studentId));
  return self || teacher ? { studentId, key: privateKey(classId, eleve) } : 403;
}

/** La clé d'une discussion d'après l'adresse demandée, sans rien vérifier (voir `listening`). */
export const roomKeyOf = (classId: string, eleve: string | null) => (eleve === null ? chatKey(classId) : privateKey(classId, eleve));

/** Entrer dans la discussion demandée (`?eleve=` = messages privés), ou la réponse de refus. */
export async function enterRoom(request: Request, classId: string): Promise<Response | { v: ClassViewer; room: Room }> {
  const refuse = (status: number) => Response.json({ error: CLASS_ERRORS[status] }, { status });
  const v = await classViewer(classId);
  if (typeof v === "number") return refuse(v);
  const room = chatRoom(v, new URL(request.url).searchParams.get("eleve"));
  return typeof room === "number" ? refuse(room) : { v, room };
}

export const CLASS_ERRORS: Record<number, string> = { 400: "Classe invalide", 401: "Non connecté", 403: "Accès refusé", 404: "Classe introuvable" };
