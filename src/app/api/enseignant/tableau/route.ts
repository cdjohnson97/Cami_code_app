import { findMission } from "@/lib/git/course";
import { findDataMission } from "@/lib/data/course";
import { isProId } from "@/lib/pro/course";
import { findGameMission } from "@/lib/jeux/course";
import { findDockerMission } from "@/lib/docker/course";
import { findLinuxMission } from "@/lib/linux/course";
import { findProtectionMission } from "@/lib/protection/course";
import { findHtmlMission } from "@/lib/html/course";
import { findSqlMission } from "@/lib/sql/course";
import { ObjectId } from "mongodb";
import { currentUserId } from "@/lib/app/requestUser";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";
import { liveCard, type Live } from "@/lib/classLive";
import { exerciseStats, hardestExercises, exerciseStatus, type LearnerProgress } from "@/lib/adminStats";
import { completedCount, totalExerciseCount, flatChapters } from "@/lib/progress";
import { findExerciseEntry } from "@/lib/staffExercises";
import { helpOf, type Dashboard, type DashHard } from "@/lib/teacherDashboard";
import { devoirDeadline, devoirExercises, isCustomId } from "@/lib/devoirs";
import { checkDeadlines } from "@/lib/cloud/deadlines";
import { privateThreads } from "@/lib/cloud/privateThreads";
import { customStates, customTitles, exerciseLabel } from "@/lib/cloud/customs";

// GET /api/enseignant/tableau : tout l'accueil enseignant d'un coup (classes du ou de la propriétaire,
// élèves en direct, réussites et lectures des 14 derniers jours, exercices où ça bloque, devoirs).
// Rôle relu en base. Le filtre par classe est fait dans le navigateur (lib/teacherDashboard.ts).

const DAY = 86_400_000;
const error = (status: number, message: string) => Response.json({ error: message }, { status });

export async function GET() {
  if (!cloudEnabled) return error(404, "Comptes désactivés");
  const me = await currentUserId();
  if (!me || !ObjectId.isValid(me)) return error(401, "Non connecté");
  const meId = new ObjectId(me);
  const { users, classes, progress, preferences, devoirs, liveNotes, classMessages } = collections();
  const viewer = await users.findOne({ _id: meId }, { projection: { role: 1 } });
  if (viewer?.role !== "teacher" && viewer?.role !== "admin") return error(403, "Réservé aux enseignant·e·s");

  checkDeadlines();
  const now = Date.now();
  const cls = await classes.find({ teacherId: meId }).sort({ createdAt: 1 }).toArray();
  const classOf = new Map<string, string[]>();
  for (const c of cls) {
    for (const m of c.members ?? []) {
      if (m.role !== "student") continue;
      const k = m.userId.toHexString();
      classOf.set(k, [...(classOf.get(k) ?? []), c._id.toHexString()]);
    }
  }
  const ids = [...classOf.keys()].map((k) => new ObjectId(k));
  const [u, prog, pref, devs, reads, answered] = await Promise.all([
    users.find({ _id: { $in: ids } }, { projection: { name: 1, live: 1 } }).toArray(),
    progress.find({ _id: { $in: ids } }, { projection: { completed: 1, completedAt: 1, code: 1, passAttempts: 1, usedSolution: 1, usedPaste: 1 } }).toArray(),
    preferences.find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray(),
    devoirs.find({ classId: { $in: cls.map((c) => c._id) } }).sort({ dueDate: 1, createdAt: -1 }).limit(40).toArray(),
    liveNotes.find({ teacherId: meId, readAt: { $gte: new Date(now - 14 * DAY) } }).sort({ readAt: -1 }).limit(100).toArray(),
    liveNotes.find({ teacherId: meId, "reply.at": { $gte: new Date(now - 14 * DAY) } }).sort({ "reply.at": -1 }).limit(50).toArray(),
  ]);
  const progById = new Map(prog.map((p) => [p._id.toHexString(), p]));
  const devIds = devs.flatMap((d) => devoirExercises(d));
  const [customDone, customNames] = await Promise.all([customStates(devIds, ids), customTitles([...devIds, ...answered.map((n) => n.exerciseId)])]);
  const passedEx = (studentId: string, x: string) =>
    isCustomId(x) ? !!customDone.get(studentId)?.[x]?.passed : !!(progById.get(studentId)?.completed as Record<string, boolean> | undefined)?.[x];
  const nameById = new Map(pref.map((p) => [p._id.toHexString(), p.name]));
  const total = totalExerciseCount();

  const students = u.map((doc) => {
    const id = doc._id.toHexString();
    const p = progById.get(id);
    const completed = (p?.completed ?? {}) as Record<string, boolean>;
    const name = nameById.get(id) || doc.name || "Élève";
    const done = completedCount(completed);
    return { id, name, classIds: classOf.get(id) ?? [], done, pct: total ? Math.round((done / total) * 100) : 0, card: liveCard({ id, name, live: (doc.live as Live | undefined) ?? null, completed }, now) };
  });

  const recent: Dashboard["recent"] = [];
  for (const p of prog) {
    for (const [exId, at] of Object.entries((p.completedAt ?? {}) as Record<string, number>)) {
      if (typeof at !== "number" || now - at > 14 * DAY || isProId(exId)) continue; // (KyaCode Pro ne regarde pas la classe)
      recent.push({ at, studentId: p._id.toHexString(), exerciseId: exId, title: findExerciseEntry(exId)?.exerciseTitle ?? findMission(exId)?.title ?? findSqlMission(exId)?.title ?? findHtmlMission(exId)?.title ?? findDataMission(exId)?.title ?? findGameMission(exId)?.title ?? findProtectionMission(exId)?.title ?? findLinuxMission(exId)?.title ?? findDockerMission(exId)?.title ?? exId, help: helpOf(p as Parameters<typeof helpOf>[0], exId) });
    }
  }
  recent.sort((a, b) => b.at - a.at);

  const hard = (studentIds: string[]): DashHard[] => {
    const learners = studentIds.map((id) => (progById.get(id) ?? {}) as LearnerProgress);
    return hardestExercises(exerciseStats(learners), 5)
      .filter((s) => s.stuck > 0)
      .map((s) => {
        const ex = flatChapters().find((f) => f.chapter.id === s.chapterId)?.chapter.exercises.find((e) => e.id === s.id);
        const stuckIds = ex ? studentIds.filter((id) => exerciseStatus(progById.get(id) as LearnerProgress, ex) === "started") : [];
        return { id: s.id, title: s.title, chapterTitle: s.chapterTitle, stuck: s.stuck, started: s.started, studentIds: stuckIds };
      });
  };
  const hardest: Dashboard["hardest"] = { all: hard(students.map((s) => s.id)) };
  for (const c of cls) {
    const k = c._id.toHexString();
    hardest[k] = hard(students.filter((s) => s.classIds.includes(k)).map((s) => s.id));
  }

  // Devoirs terminés : tous leurs exercices réussis ; la date = la dernière réussite.
  const doneAt = (studentId: string, x: string): number | null =>
    isCustomId(x) ? (customDone.get(studentId)?.[x]?.passedAt ?? null) : ((progById.get(studentId)?.completedAt as Record<string, number> | undefined)?.[x] ?? null);
  const finished: NonNullable<Dashboard["finished"]> = [];
  for (const d of devs) {
    const k = d.classId.toHexString();
    const exIds = devoirExercises(d);
    for (const s of students.filter((x) => x.classIds.includes(k))) {
      if (!exIds.every((x) => passedEx(s.id, x))) continue;
      const at = Math.max(...exIds.map((x) => doneAt(s.id, x) ?? 0));
      if (at > now - 14 * DAY) finished.push({ devoirId: d._id.toHexString(), title: d.title, classId: k, studentId: s.id, at });
    }
  }
  // Discussion de chaque classe : messages des autres depuis la dernière lecture.
  const meDoc = await users.findOne({ _id: meId }, { projection: { seen: 1, name: 1 } });
  const myPref = await preferences.findOne({ _id: meId }, { projection: { name: 1 } });
  const chat = await Promise.all(
    cls.map(async (c) => {
      const k = c._id.toHexString();
      const seenAt = meDoc?.seen?.[`chat:${k}`];
      const filter = { classId: c._id, studentId: null, authorId: { $ne: meId }, ...(seenAt ? { createdAt: { $gt: seenAt } } : {}) };
      const [unread, last] = await Promise.all([classMessages.countDocuments(filter), classMessages.findOne(filter, { sort: { createdAt: -1 } })]);
      return { classId: k, unread, last: last ? { author: last.authorName, text: last.text, at: last.createdAt.getTime() } : null };
    }),
  );

  const prive = (await Promise.all(cls.map(async (c) => (await privateThreads(c, meId, meDoc?.seen ?? {}, false)).map((t) => ({ classId: c._id.toHexString(), studentId: t.id, unread: t.unread, text: t.last?.text ?? "", at: t.last?.at ?? 0 }))))).flat().filter((t) => t.unread);
  // Retards : devoirs dont l'heure limite est passée depuis moins de 14 jours, avec les élèves qui n'ont pas fini.
  const late: NonNullable<Dashboard["late"]> = [];
  for (const d of devs) {
    const end = devoirDeadline(d.dueDate?.getTime() ?? null, d.endAt?.getTime() ?? null);
    if (end === null || end > now || now - end > 14 * DAY) continue;
    const k = d.classId.toHexString();
    const exIds = devoirExercises(d);
    const missing = students.filter((s) => s.classIds.includes(k) && !exIds.every((x) => passedEx(s.id, x)));
    if (missing.length) late.push({ devoirId: d._id.toHexString(), title: d.title, classId: k, at: end, studentIds: missing.map((s) => s.id) });
  }

  const body: Dashboard = {
    prive,
    late,
    name: ((myPref?.name as string | undefined) || meDoc?.name || "").split(" ")[0] || undefined,
    finished: finished.sort((a, b) => b.at - a.at).slice(0, 40),
    chat,
    now,
    classes: cls.map((c) => ({ id: c._id.toHexString(), name: c.name, code: c.code })),
    students,
    recent: recent.slice(0, 500),
    reads: reads.map((n) => ({ at: n.readAt!.getTime(), studentId: n.studentId.toHexString(), text: n.text })),
    replies: answered
      .filter((n) => classOf.get(n.studentId.toHexString())?.includes(n.classId.toHexString()))
      .map((n) => ({ id: n._id.toHexString(), classId: n.classId.toHexString(), studentId: n.studentId.toHexString(), exerciseId: n.exerciseId, title: exerciseLabel(n.exerciseId, customNames).title, line: n.line, text: n.reply!.text, at: n.reply!.at.getTime() })),
    hardest,
    devoirs: devs.map((d) => {
      const k = d.classId.toHexString();
      const inClass = students.filter((s) => s.classIds.includes(k));
      return {
        id: d._id.toHexString(),
        classId: k,
        title: d.title,
        exerciseTitle: devoirExercises(d).length > 1 ? `${devoirExercises(d).length} exercices` : exerciseLabel(d.exerciseId, customNames).title,
        dueDate: d.dueDate ? d.dueDate.getTime() : null,
        total: inClass.length,
        // Fini = tous les exercices du devoir réussis.
        done: inClass.filter((s) => devoirExercises(d).every((x) => passedEx(s.id, x))).length,
      };
    }),
  };
  return Response.json(body, { headers: { "cache-control": "no-store" } });
}
