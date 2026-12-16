import type { ObjectId } from "mongodb";
import { collections, type ClassDoc } from "./mongo";
import { studentIds } from "./suivi";
import { privateKey } from "@/lib/classNews";

export type Thread = { id: string; name: string; unread: number; last: { text: string; at: number; mine: boolean } | null };

/** Les messages privés d'une classe, un fil par élève, le plus récent d'abord. `all` : aussi les élèves sans message. */
export async function privateThreads(cls: ClassDoc, me: ObjectId, seen: Record<string, Date>, all: boolean): Promise<Thread[]> {
  const { classMessages, users, preferences } = collections();
  const msgs = await classMessages.find({ classId: cls._id, studentId: { $ne: null } }).sort({ createdAt: -1 }).limit(500).toArray();
  const ids = studentIds(cls).filter((id) => all || msgs.some((m) => m.studentId?.equals(id)));
  if (!ids.length) return [];
  const [u, p] = await Promise.all([
    users.find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray(),
    preferences.find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray(),
  ]);
  return u
    .map((doc) => {
      const id = doc._id.toHexString();
      const mine = msgs.filter((m) => m.studentId?.equals(doc._id));
      const since = seen[privateKey(cls._id.toHexString(), id)]?.getTime() ?? 0;
      const last = mine[0];
      return {
        id,
        name: (p.find((x) => x._id.equals(doc._id))?.name as string | undefined) || doc.name || "Élève",
        unread: mine.filter((m) => !m.authorId.equals(me) && m.createdAt.getTime() > since).length,
        last: last ? { text: last.text.slice(0, 120), at: last.createdAt.getTime(), mine: last.authorId.equals(me) } : null,
      };
    })
    .sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0) || a.name.localeCompare(b.name, "fr"));
}
