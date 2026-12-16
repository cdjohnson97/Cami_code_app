import { ObjectId } from "mongodb";
import { collections, type ClassDoc } from "./mongo";
import { NOTE_TTL_MS, type TeacherNote } from "@/lib/liveNotes";
import { nextLive, type Beat } from "@/lib/classLive";

/** Enregistre un signe de vie dans `users.live`, seulement si l'élève fait partie d'une classe. */
export async function recordBeat(userId: ObjectId, beat: Beat): Promise<boolean> {
  const { users } = collections();
  const user = await users.findOne({ _id: userId }, { projection: { classId: 1, live: 1 } });
  if (!user?.classId) return false;
  await users.updateOne({ _id: userId }, { $set: { live: nextLive(user.live ?? null, beat, Date.now()) } });
  return true;
}

/**
 * Les commentaires non lus sur une ligne d'un exercice du parcours (5 au plus), pour la bulle du Professeur et VS Code.
 * Les mots sur tout un exercice, ou sur un exercice de prof, passent par la cloche et l'espace classe de l'élève.
 */
export async function notesFor(userId: ObjectId): Promise<TeacherNote[]> {
  const { liveNotes, users, preferences } = collections();
  const since = new Date(Date.now() - NOTE_TTL_MS);
  const docs = await liveNotes.find({ studentId: userId, readAt: null, createdAt: { $gte: since }, line: { $gt: 0 }, exerciseId: { $not: /^custom:/ } }).sort({ createdAt: 1 }).limit(5).toArray();
  if (!docs.length) return [];
  const teacherIds = [...new Set(docs.map((d) => d.teacherId.toHexString()))].map((id) => new ObjectId(id));
  const [u, p] = await Promise.all([
    users.find({ _id: { $in: teacherIds } }, { projection: { name: 1 } }).toArray(),
    preferences.find({ _id: { $in: teacherIds } }, { projection: { name: 1 } }).toArray(),
  ]);
  const name = (id: ObjectId) =>
    p.find((x) => x._id.equals(id))?.name || u.find((x) => x._id.equals(id))?.name || "Ton enseignant·e";
  return docs.map((d) => ({ id: d._id.toHexString(), exerciseId: d.exerciseId, line: d.line, text: d.text, teacher: name(d.teacherId), teacherId: d.teacherId.toHexString(), createdAt: d.createdAt.getTime() }));
}

/** La classe si `me` en est le ou la propriétaire, ou admin (rôle relu en base) ; sinon le code d'erreur. */
export async function classForTeacher(me: string | undefined, classId: string): Promise<ClassDoc | 400 | 401 | 403 | 404> {
  if (!me || !ObjectId.isValid(me)) return 401;
  if (!ObjectId.isValid(classId)) return 400;
  const { classes, users } = collections();
  const [cls, viewer] = await Promise.all([
    classes.findOne({ _id: new ObjectId(classId) }),
    users.findOne({ _id: new ObjectId(me) }, { projection: { role: 1 } }),
  ]);
  if (!cls) return 404;
  if (viewer?.role !== "admin" && cls.teacherId.toHexString() !== me) return 403;
  return cls;
}
