import { ObjectId } from "mongodb";
import { auth } from "@/auth";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";
import { chatKey, newsCount, SEEN_KEYS, unseen } from "@/lib/classNews";
import { devoirWhen } from "@/lib/devoirs";

// GET  : ce qui est nouveau pour l'élève connecté·e dans sa classe (badge de notification + fenêtre d'accueil).
// POST { keys: ["devoirs" | "annonces" | "badges" | "chat"] } : marque ces rubriques comme vues.

const error = (status: number, message: string) => Response.json({ error: message }, { status });
const LIST = 5;

async function student() {
  if (!cloudEnabled) return null;
  const id = (await auth())?.user?.id;
  if (!id || !ObjectId.isValid(id)) return null;
  const me = new ObjectId(id);
  const user = await collections().users.findOne({ _id: me }, { projection: { role: 1, classId: 1, seen: 1 } });
  return user ? { me, user } : null;
}

export async function GET() {
  const s = await student();
  if (!s) return error(401, "Non connecté");
  const { user, me } = s;
  if ((user.role && user.role !== "student") || !user.classId) return Response.json({ classId: null, total: 0 });
  const { classes, devoirs, annonces, classBadges, classMessages } = collections();
  const cid = user.classId;
  const seen = user.seen ?? {};
  const chatSeen = seen[chatKey(cid.toHexString())];
  const [cls, devs, anns, badges, unread] = await Promise.all([
    classes.findOne({ _id: cid }, { projection: { name: 1 } }),
    devoirs.find({ classId: cid, ...(seen.devoirs ? { createdAt: { $gt: seen.devoirs } } : {}) }).sort({ createdAt: -1 }).limit(20).toArray(),
    annonces.find({ classId: cid, ...(seen.annonces ? { createdAt: { $gt: seen.annonces } } : {}) }).sort({ createdAt: -1 }).limit(20).toArray(),
    classBadges.find({ classId: cid, "awards.userId": me }).toArray(),
    classMessages.countDocuments({ classId: cid, authorId: { $ne: me }, ...(chatSeen ? { createdAt: { $gt: chatSeen } } : {}) }),
  ]);
  if (!cls) return Response.json({ classId: null, total: 0 });
  const now = Date.now();
  const myBadges = unseen(
    badges.map((b) => ({ b, createdAt: b.awards!.find((a) => a.userId.equals(me))!.at })),
    seen.badges,
  );
  const counts = { devoirs: devs.length, annonces: anns.length, badges: myBadges.length, messages: unread };
  return Response.json(
    {
      classId: cid.toHexString(),
      className: cls.name,
      counts,
      total: newsCount(counts),
      devoirs: devs.slice(0, LIST).map((d) => {
        const when = devoirWhen({ dueDate: d.dueDate?.toISOString() ?? null, startAt: d.startAt?.toISOString() ?? null, endAt: d.endAt?.toISOString() ?? null }, now);
        return { id: d._id.toHexString(), title: d.title, exam: !!d.endAt, when: when.text, count: (d.exerciseIds?.length ?? 1) };
      }),
      annonces: anns.slice(0, LIST).map((a) => ({ id: a._id.toHexString(), title: a.title, content: a.content.slice(0, 200), createdAt: a.createdAt.toISOString() })),
      badges: myBadges.slice(0, LIST).map(({ b }) => ({ id: b._id.toHexString(), name: b.name, icon: b.icon })),
    },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const s = await student();
  if (!s) return error(401, "Non connecté");
  const body = (await request.json().catch(() => null)) as { keys?: unknown } | null;
  const keys = Array.isArray(body?.keys) ? body.keys.filter((k): k is string => typeof k === "string") : [];
  const now = new Date();
  const set: Record<string, Date> = {};
  for (const k of keys) {
    if ((SEEN_KEYS as readonly string[]).includes(k)) set[`seen.${k}`] = now;
    else if (k === "chat" && s.user.classId) set[`seen.${chatKey(s.user.classId.toHexString())}`] = now;
  }
  if (!Object.keys(set).length) return error(400, "Rien à marquer");
  await collections().users.updateOne({ _id: s.me }, { $set: set });
  return Response.json({ ok: true });
}
