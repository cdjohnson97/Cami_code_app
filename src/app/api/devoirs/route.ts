import { ObjectId } from "mongodb";
import { currentUserId } from "@/lib/app/requestUser";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";
import { replyView } from "@/lib/liveNotes";
import { validateDevoir } from "@/lib/cloud/shape";
import { cleanExerciseIds, devoirExercises, devoirRow } from "@/lib/devoirs";
import { customObjectId, isCustomId } from "@/lib/devoirs";
import { notify } from "@/lib/cloud/push";
import { studentIds } from "@/lib/cloud/suivi";
import { customStates, customTitles, exerciseLabel } from "@/lib/cloud/customs";

const error = (status: number, message: string) => Response.json({ error: message }, { status });

async function currentUser() {
  if (!cloudEnabled) return null;
  const id = await currentUserId(); // session du site ou jeton d'appareil (VS Code)
  // Le rôle n'est pas pris dans la session : chaque route le relit en base (il peut avoir changé).
  return id && ObjectId.isValid(id) ? { id: new ObjectId(id) } : null;
}

// GET /api/devoirs — enseignant: ses devoirs par classe ; élève: devoirs de sa classe
export async function GET(request: Request) {
  const me = await currentUser();
  if (!me) return error(401, "Non connecté");

  const { users, classes, devoirs } = collections();
  const { searchParams } = new URL(request.url);
  const classId = searchParams.get("classId");
  if (classId && !ObjectId.isValid(classId)) return error(400, "ID de classe invalide");

  const meUser = await users.findOne({ _id: me.id }, { projection: { role: 1, classId: 1 } });
  const role = meUser?.role ?? "student";

  const filter: Record<string, unknown> = {};
  if (role === "admin") {
    if (classId) filter.classId = new ObjectId(classId as string);
  } else if (role === "teacher") {
    // Vérifier que la classe appartient à l'enseignant
    if (classId) {
      const cls = await classes.findOne({ _id: new ObjectId(classId as string), teacherId: me.id });
      if (!cls) return error(403, "Classe introuvable ou non autorisée");
      filter.classId = new ObjectId(classId as string);
    } else {
      filter.teacherId = me.id;
    }
  } else {
    // Élève : devoirs de sa classe
    if (!meUser?.classId) return Response.json({ devoirs: [] });
    filter.classId = meUser.classId;
  }

  const docs = await devoirs.find(filter).sort({ createdAt: -1 }).toArray();
  // Pour un·e élève : où il ou elle en est sur chaque exercice (réussi / essayé / pas fait), calculé
  // depuis sa progression (lib/devoirs.ts). Plus de « rendu » manuel.
  const myProgress = role === "student" && docs.length ? await collections().progress.findOne({ _id: me.id }, { projection: { completed: 1, completedAt: 1, code: 1, usedSolution: 1, usedPaste: 1 } }) : null;
  const allIds = docs.flatMap((d) => devoirExercises(d));
  const titles = await customTitles(allIds);
  // Les mots du ou de la prof sur ces exercices, montrés à l'élève sous chacun d'eux.
  const notes = role === "student" && allIds.length ? await collections().liveNotes.find({ studentId: me.id, exerciseId: { $in: allIds } }).sort({ createdAt: -1 }).limit(200).toArray() : [];
  const myCustom = role === "student" ? ((await customStates(allIds, [me.id])).get(me.id.toHexString()) ?? {}) : {};
  return Response.json({
    devoirs: docs.map((d) => {
      const ids = devoirExercises(d);
      const row = role === "student" ? devoirRow(myProgress as Parameters<typeof devoirRow>[0], ids, d.dueDate?.getTime() ?? null, { startAt: d.startAt?.getTime() ?? null, endAt: d.endAt?.getTime() ?? null }, myCustom) : null;
      return {
        id: d._id.toHexString(),
        classId: d.classId.toHexString(),
        exerciseId: d.exerciseId,
        exercises: ids.map((id, i) => {
          const e = exerciseLabel(id, titles);
          // Où l'ouvrir : le chapitre du cours, ou la page de l'exercice du prof.
          const href = e.custom ? `/eleve/exercice/${encodeURIComponent(id)}` : e.chapterId ? `/chapitre/${e.chapterId}` : null;
          return { id, title: e.title, chapterId: e.chapterId, chapterTitle: e.chapterTitle, custom: e.custom, href, ...(row ? { status: row.cells[i].status, late: row.cells[i].late, comments: notes.filter((n) => n.exerciseId === id).slice(0, 5).map((n) => ({ id: n._id.toHexString(), line: n.line, text: n.text, reply: replyView(n.reply) })) } : {}) };
        }),
        title: d.title,
        dueDate: d.dueDate?.toISOString() ?? null,
        startAt: d.startAt?.toISOString() ?? null,
        endAt: d.endAt?.toISOString() ?? null,
        createdBy: d.createdBy.toHexString(),
        createdAt: d.createdAt.toISOString(),
        ...(row ? { passed: row.passed, total: row.total, state: row.state } : {}),
      };
    }),
  });
}

// POST /api/devoirs — créer un devoir (enseignant ou admin)
export async function POST(request: Request) {
  const me = await currentUser();
  if (!me) return error(401, "Non connecté");

  const { users, classes, devoirs } = collections();
  const meUser = await users.findOne({ _id: me.id }, { projection: { role: 1 } });
  const role = meUser?.role ?? "student";
  if (role !== "teacher" && role !== "admin") return error(403, "Seuls les enseignants peuvent créer des devoirs");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error(400, "JSON invalide");
  }

  // Devoirs riches : `exerciseIds` (1 à 20 exercices du cours) ; `exerciseId` seul reste accepté.
  let exerciseIds: string[] | null = null;
  if (body && typeof body === "object" && "exerciseIds" in body) {
    const { exerciseIds: raw, ...rest } = body as Record<string, unknown>;
    exerciseIds = cleanExerciseIds(raw);
    if (!exerciseIds) return error(400, "Choisis entre 1 et 20 exercices du parcours.");
    // Exercices de prof : seulement les siens (un admin peut utiliser ceux de tout le monde).
    const customs = exerciseIds.filter(isCustomId);
    if (customs.length) {
      const owned = await collections().customExercises.countDocuments({ _id: { $in: customs.map((x) => new ObjectId(customObjectId(x))) }, ...(role === "admin" ? {} : { teacherId: me.id }) });
      if (owned !== customs.length) return error(400, "Un des exercices choisis n’existe plus ou n’est pas à toi.");
    }
    body = { ...rest, exerciseId: exerciseIds[0] };
  }
  const result = validateDevoir(body);
  if (!result.ok) return error(400, `Champ invalide: ${result.field}`);

  const { classId, exerciseId, title, dueDate, startAt, endAt } = result.value as {
    classId: string;
    exerciseId: string;
    title: string;
    dueDate: string | null;
    startAt?: string | null;
    endAt?: string | null;
  };
  // Examen : début et fin ensemble, dans le bon ordre.
  const instant = (v: string | null | undefined) => (v ? new Date(v) : null);
  const start = instant(startAt);
  const end = instant(endAt);
  if ((start && Number.isNaN(start.getTime())) || (end && Number.isNaN(end.getTime()))) return error(400, "Heure de l'examen invalide.");
  if (!!start !== !!end) return error(400, "Un examen a une heure de début et une heure de fin.");
  if (start && end && end <= start) return error(400, "L'heure de fin doit être après l'heure de début.");

  if (!ObjectId.isValid(classId)) return error(400, "ID de classe invalide");

  // Vérifier l'autorisation sur la classe
  const cls = await classes.findOne({ _id: new ObjectId(classId as string) });
  if (!cls) return error(404, "Classe introuvable");
  if (role === "teacher" && cls.teacherId.toHexString() !== me.id.toHexString()) {
    return error(403, "Vous n'êtes pas l'enseignant de cette classe");
  }

  const now = new Date();
  const inserted = await devoirs.insertOne({
    _id: new ObjectId(),
    classId: new ObjectId(classId),
    exerciseId,
    exerciseIds: exerciseIds ?? [exerciseId],
    title,
    dueDate: dueDate ? new Date(dueDate) : end,
    startAt: start,
    endAt: end,
    createdBy: me.id,
    createdAt: now,
  });

  notify(studentIds(cls), "devoirs", { title: end ? "Nouvel examen" : "Nouveau devoir", body: `« ${title} » (${cls.name})`, url: end ? "/eleve/examens" : "/eleve/devoirs", tag: `devoir:${inserted.insertedId.toHexString()}` });

  return Response.json({
    ok: true,
    devoir: {
      id: inserted.insertedId.toHexString(),
      classId,
      exerciseId,
      title,
      dueDate: dueDate ?? null,
      createdBy: me.id,
      createdAt: now.toISOString(),
    },
  });
}
