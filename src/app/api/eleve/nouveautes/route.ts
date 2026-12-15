import { currentUserId } from "@/lib/app/requestUser";
import { ObjectId } from "mongodb";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";
import { chatKey, newsCount, SEEN_KEYS, unseen } from "@/lib/classNews";
import { customObjectId, devoirWhen, isCustomId } from "@/lib/devoirs";
import { customTitles, exerciseLabel } from "@/lib/cloud/customs";

// GET  : ce qui est nouveau pour l'élève connecté·e dans sa classe (badge de notification + fenêtre d'accueil).
// POST { keys: ["devoirs" | "annonces" | "badges" | "chat"] } : marque ces rubriques comme vues.

const error = (status: number, message: string) => Response.json({ error: message }, { status });
const LIST = 5;

async function student() {
  if (!cloudEnabled) return null;
  const id = await currentUserId(); // session du site ou jeton d'appli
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
  // Le défi de la semaine en cours, s'il n'est pas encore réussi (rappel sur l'accueil, pas compté dans la pastille).
  const ch = await collections().classChallenges.findOne({ classId: cid, endAt: { $gt: new Date() } }, { sort: { startAt: -1 } });
  let defi: { title: string; endAt: number; href: string | null } | null = null;
  if (ch) {
    const custom = isCustomId(ch.exerciseId);
    const done = custom
      ? !!(await collections().customSubmissions.findOne({ _id: `${customObjectId(ch.exerciseId)}:${me.toHexString()}`, passed: true }, { projection: { _id: 1 } }))
      : !!(await collections().progress.findOne({ _id: me, [`completed.${ch.exerciseId}`]: true }, { projection: { _id: 1 } }));
    if (!done) {
      const e = exerciseLabel(ch.exerciseId, await customTitles([ch.exerciseId]));
      defi = { title: e.title, endAt: ch.endAt.getTime(), href: e.custom ? `/eleve/exercice/${encodeURIComponent(ch.exerciseId)}` : e.chapterId ? `/chapitre/${e.chapterId}` : null };
    }
  }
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
      counts: { ...counts, defi: defi ? 1 : 0 },
      total: newsCount(counts),
      defi,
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
