import { currentUserId } from "@/lib/app/requestUser";
import { ObjectId } from "mongodb";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";
import { chatKey, newsCount, privateKey, SEEN_KEYS, studentNotifs, unseen } from "@/lib/classNews";
import { customObjectId, devoirDeadline, devoirExercises, devoirRow, devoirWhen, isCustomId } from "@/lib/devoirs";
import { checkDeadlines } from "@/lib/cloud/deadlines";
import { customStates, customTitles, exerciseLabel } from "@/lib/cloud/customs";

// GET  : ce qui est nouveau pour l'élève connecté·e dans sa classe (badge de notification + fenêtre d'accueil).
// POST { keys: ["devoirs" | "annonces" | "badges" | "chat" | "commentaires"] } : marque ces rubriques comme vues.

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
  checkDeadlines();
  const { user, me } = s;
  if ((user.role && user.role !== "student") || !user.classId) return Response.json({ classId: null, total: 0 });
  const { classes, devoirs, annonces, classBadges, classMessages, liveNotes, progress, users, preferences } = collections();
  const cid = user.classId;
  const seen = user.seen ?? {};
  const now = Date.now();
  const fresh = (key: string) => (seen[key] ? { createdAt: { $gt: seen[key] } } : {});
  const room = (studentId: ObjectId | null, key: string) => {
    const filter = { classId: cid, studentId, authorId: { $ne: me }, ...fresh(key) };
    return Promise.all([classMessages.countDocuments(filter), classMessages.findOne(filter, { sort: { createdAt: -1 } })]);
  };
  const [cls, allDevs, anns, badges, [unread, lastMsg], [privateUnread, lastPrivate], notes] = await Promise.all([
    classes.findOne({ _id: cid }, { projection: { name: 1 } }),
    devoirs.find({ classId: cid }).sort({ createdAt: -1 }).limit(60).toArray(),
    annonces.find({ classId: cid, ...fresh("annonces") }).sort({ createdAt: -1 }).limit(20).toArray(),
    classBadges.find({ classId: cid, "awards.userId": me }).toArray(),
    room(null, chatKey(cid.toHexString())),
    room(me, privateKey(cid.toHexString(), me.toHexString())),
    liveNotes.find({ studentId: me, readAt: null, createdAt: { $gt: new Date(now - 30 * 86_400_000) } }).sort({ createdAt: -1 }).limit(20).toArray(),
  ]);
  if (!cls) return Response.json({ classId: null, total: 0 });
  const devs = allDevs.filter((d) => !seen.devoirs || d.createdAt > seen.devoirs);
  const exIds = [...allDevs.flatMap((d) => devoirExercises(d)), ...notes.map((n) => n.exerciseId)];
  const teacherIds = notes.map((n) => n.teacherId);
  const [mine, custom, titles, tu, tp] = await Promise.all([
    allDevs.length ? progress.findOne({ _id: me }, { projection: { completed: 1, completedAt: 1 } }) : null,
    customStates(exIds, [me]),
    customTitles(exIds),
    teacherIds.length ? users.find({ _id: { $in: teacherIds } }, { projection: { name: 1 } }).toArray() : [],
    teacherIds.length ? preferences.find({ _id: { $in: teacherIds } }, { projection: { name: 1 } }).toArray() : [],
  ]);
  // Le défi de la semaine en cours, s'il n'est pas encore réussi (rappel sur l'accueil, pas compté dans la pastille).
  const ch = await collections().classChallenges.findOne({ classId: cid, endAt: { $gt: new Date() } }, { sort: { startAt: -1 } });
  let defi: { id: string; title: string; endAt: number; href: string | null } | null = null;
  if (ch) {
    const custom = isCustomId(ch.exerciseId);
    const done = custom
      ? !!(await collections().customSubmissions.findOne({ _id: `${customObjectId(ch.exerciseId)}:${me.toHexString()}`, passed: true }, { projection: { _id: 1 } }))
      : !!(await collections().progress.findOne({ _id: me, [`completed.${ch.exerciseId}`]: true }, { projection: { _id: 1 } }));
    if (!done) {
      const e = exerciseLabel(ch.exerciseId, await customTitles([ch.exerciseId]));
      defi = { id: ch._id.toHexString(), title: e.title, endAt: ch.endAt.getTime(), href: e.custom ? `/eleve/exercice/${encodeURIComponent(ch.exerciseId)}` : e.chapterId ? `/chapitre/${e.chapterId}` : null };
    }
  }
  const myBadges = unseen(
    badges.map((b) => ({ b, createdAt: b.awards!.find((a) => a.userId.equals(me))!.at })),
    seen.badges,
  );
  const counts = { devoirs: devs.length, annonces: anns.length, badges: myBadges.length, messages: unread, prive: privateUnread, commentaires: notes.length };
  const last = (m: typeof lastMsg) => (m ? { author: m.authorName, text: m.text, at: m.createdAt.getTime() } : null);
  const notifs = studentNotifs({
    now,
    devoirs: allDevs.map((d) => ({
      id: d._id.toHexString(),
      title: d.title,
      exam: !!d.endAt,
      createdAt: d.createdAt.getTime(),
      isNew: devs.includes(d),
      done: devoirRow(mine as Parameters<typeof devoirRow>[0], devoirExercises(d), null, {}, custom.get(me.toHexString()) ?? {}).state === "done",
      upcoming: !!d.startAt && d.startAt.getTime() > now,
      deadline: devoirDeadline(d.dueDate?.getTime() ?? null, d.endAt?.getTime() ?? null),
    })),
    annonces: anns.map((a) => ({ id: a._id.toHexString(), title: a.title, at: a.createdAt.getTime() })),
    badges: myBadges.map(({ b, createdAt }) => ({ id: b._id.toHexString(), name: b.name, at: createdAt.getTime() })),
    comments: notes.map((n) => {
      const e = exerciseLabel(n.exerciseId, titles);
      const teacher = (tp.find((x) => x._id.equals(n.teacherId))?.name as string | undefined) || tu.find((x) => x._id.equals(n.teacherId))?.name || "Ton prof";
      // Exercice du cours : le mot s'affiche dans le chapitre, où l'élève peut répondre.
      const note = e.custom ? undefined : { id: n._id.toHexString(), exerciseId: n.exerciseId, line: n.line, text: n.text, teacher, createdAt: n.createdAt.getTime() };
      return { note, id: n._id.toHexString(), teacher, exercise: e.title, text: n.text, at: n.createdAt.getTime(), href: e.custom ? `/eleve/exercice/${encodeURIComponent(n.exerciseId)}` : `/chapitre/${e.chapterId}` };
    }),
    chat: { unread, last: last(lastMsg) },
    prive: { unread: privateUnread, last: last(lastPrivate) },
    defi: defi && ch ? { id: defi.id, title: defi.title, startAt: ch.startAt.getTime() } : null,
  });
  return Response.json(
    {
      classId: cid.toHexString(),
      className: cls.name,
      counts: { ...counts, defi: defi ? 1 : 0 },
      total: newsCount(counts),
      now,
      notifs: notifs.slice(0, 30),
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
  // Les commentaires du prof gardent chacun leur « lu » : il ou elle le voit à côté du mot.
  const notes = keys.includes("commentaires");
  if (notes) await collections().liveNotes.updateMany({ studentId: s.me, readAt: null }, { $set: { readAt: now } });
  if (!Object.keys(set).length) return notes ? Response.json({ ok: true }) : error(400, "Rien à marquer");
  await collections().users.updateOne({ _id: s.me }, { $set: set });
  return Response.json({ ok: true });
}
