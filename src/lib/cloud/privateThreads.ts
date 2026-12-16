import type { ObjectId } from "mongodb";
import { collections, type ClassDoc } from "./mongo";
import { studentIds } from "./suivi";
import { privateKey } from "@/lib/classNews";

export type Thread = { id: string; name: string; unread: number; last: { text: string; at: number; mine: boolean } | null };

type Row = { _id: ObjectId; text: string; at: Date; by: ObjectId; received: (Date | null)[] };

/** Les messages privés d'une classe, un fil par élève, le plus récent d'abord. `all` : aussi les élèves sans message. */
export async function privateThreads(cls: ClassDoc, me: ObjectId, seen: Record<string, Date>, all: boolean): Promise<Thread[]> {
  const { classMessages, users, preferences } = collections();
  // Un résultat par élève, calculé par MongoDB : une classe très bavarde ne cache pas les vieilles conversations.
  const rows = await classMessages
    .aggregate<Row>([
      { $match: { classId: cls._id, studentId: { $ne: null } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: "$studentId", text: { $first: "$text" }, at: { $first: "$createdAt" }, by: { $first: "$authorId" }, received: { $push: { $cond: [{ $ne: ["$authorId", me] }, "$createdAt", null] } } } },
    ])
    .toArray();
  const threads = new Map(rows.map((r) => [r._id.toHexString(), r]));
  const ids = studentIds(cls).filter((id) => all || threads.has(id.toHexString()));
  if (!ids.length) return [];
  const [u, p] = await Promise.all([
    users.find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray(),
    preferences.find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray(),
  ]);
  const shownName = new Map(p.map((x) => [x._id.toHexString(), x.name as string | undefined]));
  return u
    .map((doc) => {
      const id = doc._id.toHexString();
      const t = threads.get(id);
      const since = seen[privateKey(cls._id.toHexString(), id)]?.getTime() ?? 0;
      return {
        id,
        name: shownName.get(id) || doc.name || "Élève",
        unread: t ? t.received.filter((d) => d && d.getTime() > since).length : 0,
        last: t ? { text: t.text.slice(0, 120), at: t.at.getTime(), mine: t.by.equals(me) } : null,
      };
    })
    .sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0) || a.name.localeCompare(b.name, "fr"));
}
