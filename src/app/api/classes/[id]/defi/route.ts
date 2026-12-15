import { ObjectId } from "mongodb";
import { collections, type ClassChallengeDoc, type ClassDoc } from "@/lib/cloud/mongo";
import { CLASS_ERRORS, classViewer } from "@/lib/cloud/classAccess";
import { customStates, customTitles, exerciseLabel } from "@/lib/cloud/customs";
import { exerciseStatus, type LearnerProgress } from "@/lib/adminStats";
import { challengeBoard, challengeWindow, type ChallengeEntry } from "@/lib/challenge";
import { cleanExerciseIds, isCustomId, customObjectId, starterOf } from "@/lib/devoirs";
import { helpOf } from "@/lib/teacherDashboard";

// Défi de la semaine d'une classe (2026-12-15).
// GET    : le défi en cours (ou le dernier), son classement, et les 5 défis précédents avec leur podium.
// POST   { exerciseId, endAt? } : lancer un défi (prof propriétaire ou admin) ; remplace celui en cours.
// DELETE : arrêter le défi en cours.

const error = (status: number, message: string) => Response.json({ error: message }, { status });
type Ctx = { params: Promise<{ id: string }> };

async function board(cls: ClassDoc, ch: ClassChallengeDoc) {
  const ids = (cls.members ?? []).filter((m) => m.role === "student").map((m) => m.userId);
  const { users, preferences, progress } = collections();
  const custom = isCustomId(ch.exerciseId);
  const [u, pref, prog, cust] = await Promise.all([
    users.find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray(),
    preferences.find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray(),
    custom
      ? Promise.resolve([])
      : progress.find({ _id: { $in: ids } }, { projection: { [`completed.${ch.exerciseId}`]: 1, [`completedAt.${ch.exerciseId}`]: 1, [`code.${ch.exerciseId}`]: 1, [`passAttempts.${ch.exerciseId}`]: 1, [`usedSolution.${ch.exerciseId}`]: 1, [`usedPaste.${ch.exerciseId}`]: 1 } }).toArray(),
    custom ? customStates([ch.exerciseId], ids) : Promise.resolve(new Map()),
  ]);
  const starter = custom ? "" : starterOf(ch.exerciseId);
  const entries: ChallengeEntry[] = u.map((doc) => {
    const id = doc._id.toHexString();
    const name = ((pref.find((p) => p._id.equals(doc._id))?.name as string | undefined) || doc.name || "Élève").split(" ")[0];
    if (custom) {
      const c = cust.get(id)?.[ch.exerciseId];
      return { studentId: id, name, passed: !!c?.passed, at: c?.passedAt ?? null, attempts: c?.attempts ?? 0, help: c?.pasted ? "paste" : null, started: !!c };
    }
    const p = (prog.find((x) => x._id.equals(doc._id)) ?? {}) as LearnerProgress & { completedAt?: Record<string, number>; passAttempts?: Record<string, number> };
    const status = exerciseStatus(p, { id: ch.exerciseId, starter });
    return { studentId: id, name, passed: status === "passed", at: p.completedAt?.[ch.exerciseId] ?? null, attempts: p.passAttempts?.[ch.exerciseId] ?? 0, help: helpOf(p, ch.exerciseId), started: status === "started" };
  });
  return challengeBoard(entries, ch.startAt.getTime(), ch.endAt.getTime());
}

export async function GET(_request: Request, context: Ctx) {
  const v = await classViewer((await context.params).id);
  if (typeof v === "number") return error(v, CLASS_ERRORS[v]);
  const docs = await collections().classChallenges.find({ classId: v.cls._id }).sort({ startAt: -1 }).limit(6).toArray();
  const titles = await customTitles(docs.map((d) => d.exerciseId));
  const now = Date.now();
  const view = async (d: ClassChallengeDoc, full: boolean) => {
    const e = exerciseLabel(d.exerciseId, titles);
    const b = await board(v.cls, d);
    return {
      id: d._id.toHexString(),
      exercise: { ...e, href: e.custom ? `/eleve/exercice/${encodeURIComponent(d.exerciseId)}` : e.chapterId ? `/chapitre/${e.chapterId}` : null },
      startAt: d.startAt.getTime(),
      endAt: d.endAt.getTime(),
      active: d.endAt.getTime() > now,
      ...(full ? { board: b } : { podium: b.ranked.slice(0, 3).map((r) => ({ name: r.name, rank: r.rank })), count: b.ranked.length }),
    };
  };
  const [current, ...older] = docs;
  return Response.json(
    { me: v.me.toHexString(), staff: v.staff, current: current ? await view(current, true) : null, history: await Promise.all(older.slice(0, 5).map((d) => view(d, false))) },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: Request, context: Ctx) {
  const v = await classViewer((await context.params).id);
  if (typeof v === "number") return error(v, CLASS_ERRORS[v]);
  if (!v.staff) return error(403, "Seul le ou la prof de la classe lance un défi.");
  const body = (await request.json().catch(() => null)) as { exerciseId?: unknown; endAt?: unknown } | null;
  const ids = cleanExerciseIds([body?.exerciseId]);
  if (!ids) return error(400, "Choisis un exercice.");
  const [exerciseId] = ids;
  if (isCustomId(exerciseId) && !(await collections().customExercises.findOne({ _id: new ObjectId(customObjectId(exerciseId)), ...(v.role === "admin" ? {} : { teacherId: v.me }) }, { projection: { _id: 1 } })))
    return error(400, "Cet exercice n’existe plus ou n’est pas à toi.");
  const now = Date.now();
  const end = typeof body?.endAt === "string" && !Number.isNaN(Date.parse(body.endAt)) ? Date.parse(body.endAt) : null;
  const win = challengeWindow(now, end);
  if (!win) return error(400, "La fin du défi doit être entre 1 heure et 31 jours après maintenant.");
  const { classChallenges } = collections();
  // Un seul défi à la fois : celui en cours s'arrête.
  await classChallenges.updateMany({ classId: v.cls._id, endAt: { $gt: new Date(now) } }, { $set: { endAt: new Date(now) } });
  const _id = new ObjectId();
  await classChallenges.insertOne({ _id, classId: v.cls._id, exerciseId, startAt: new Date(win.startAt), endAt: new Date(win.endAt), createdBy: v.me, createdAt: new Date(now) });
  return Response.json({ ok: true, id: _id.toHexString() });
}

export async function DELETE(_request: Request, context: Ctx) {
  const v = await classViewer((await context.params).id);
  if (typeof v === "number") return error(v, CLASS_ERRORS[v]);
  if (!v.staff) return error(403, "Seul le ou la prof de la classe arrête un défi.");
  const now = new Date();
  await collections().classChallenges.updateMany({ classId: v.cls._id, endAt: { $gt: now } }, { $set: { endAt: now } });
  return Response.json({ ok: true });
}
