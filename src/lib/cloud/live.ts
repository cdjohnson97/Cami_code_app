import type { ObjectId } from "mongodb";
import { collections } from "./mongo";
import { nextLive, type Beat } from "@/lib/classLive";

/** Enregistre un signe de vie dans `users.live`, seulement si l'élève fait partie d'une classe. */
export async function recordBeat(userId: ObjectId, beat: Beat): Promise<boolean> {
  const { users } = collections();
  const user = await users.findOne({ _id: userId }, { projection: { classId: 1, live: 1 } });
  if (!user?.classId) return false;
  await users.updateOne({ _id: userId }, { $set: { live: nextLive(user.live ?? null, beat, Date.now()) } });
  return true;
}
