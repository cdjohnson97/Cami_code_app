import { ObjectId } from "mongodb";
import { currentUserId } from "@/lib/app/requestUser";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";
import { classForTeacher } from "@/lib/cloud/live";
import { cleanNote, replyView } from "@/lib/liveNotes";
import { liveCard } from "@/lib/classLive";
import { findChapterEntry, langKeyFor } from "@/lib/progress";
import { findExerciseEntry } from "@/lib/staffExercises";
import { customObjectId, isCustomId } from "@/lib/devoirs";
import { textToHtml } from "@/lib/customExercise";
import { notify } from "@/lib/cloud/push";
import { rateLimit } from "@/lib/rateLimit";

// Le code d'un élève en direct (lecture seule) et les commentaires de l'enseignant·e sur ses lignes.
// GET : code de l'exercice en cours (ou de ?exercice=…), énoncé, commentaires des dernières 24 h.
// POST { exerciseId, line, text } : nouveau commentaire. Propriétaire de la classe ou admin seulement.

const error = (status: number, message: string) => Response.json({ error: message }, { status });
const MESSAGES = { 400: "ID invalide", 401: "Non connecté", 403: "Accès refusé", 404: "Classe introuvable" } as const;

async function access(context: { params: Promise<{ id: string; studentId: string }> }) {
  if (!cloudEnabled) return error(404, "Comptes désactivés");
  const me = (await currentUserId()) ?? undefined;
  const { id, studentId } = await context.params;
  const cls = await classForTeacher(me, id);
  if (typeof cls === "number") return error(cls, MESSAGES[cls]);
  if (!ObjectId.isValid(studentId)) return error(400, MESSAGES[400]);
  const student = new ObjectId(studentId);
  if (!(cls.members ?? []).some((m) => m.role === "student" && m.userId.equals(student))) return error(404, "Élève introuvable dans cette classe");
  return { cls, student, me: new ObjectId(me!) };
}

export async function GET(request: Request, context: { params: Promise<{ id: string; studentId: string }> }) {
  const a = await access(context);
  if (a instanceof Response) return a;
  const { users, progress, preferences, liveNotes } = collections();
  const [u, prog, pref] = await Promise.all([
    users.findOne({ _id: a.student }, { projection: { name: 1, live: 1 } }),
    progress.findOne({ _id: a.student }, { projection: { code: 1, completed: 1 } }),
    preferences.findOne({ _id: a.student }, { projection: { name: 1 } }),
  ]);
  const asked = new URL(request.url).searchParams.get("exercice");
  // Les commentaires de cet exercice. Ceux sur tout l'exercice (ligne 0) sont à part : l'extension VS Code déjà
  // installée chez les profs ne sait afficher que des numéros de ligne.
  const comments = async (exerciseId: string) => {
    const docs = await liveNotes.find({ studentId: a.student, exerciseId }).sort({ createdAt: -1 }).limit(60).toArray();
    const all = docs.reverse().map((n) => ({ id: n._id.toHexString(), line: n.line, text: n.text, createdAt: n.createdAt.getTime(), readAt: n.readAt ? n.readAt.getTime() : null, reply: replyView(n.reply) }));
    return { notes: all.filter((n) => n.line > 0), general: all.filter((n) => n.line === 0) };
  };
  // Exercice écrit par le ou la prof : énoncé et code depuis custom_submissions.
  if (isCustomId(asked)) {
    const { customExercises, customSubmissions } = collections();
    const doc = await customExercises.findOne({ _id: new ObjectId(customObjectId(asked)) });
    const sub = doc ? await customSubmissions.findOne({ _id: `${doc._id.toHexString()}:${a.student.toHexString()}` }) : null;
    const name = pref?.name || u?.name || "Élève";
    return Response.json(
      {
        now: Date.now(),
        card: liveCard({ id: a.student.toHexString(), name, live: u?.live ?? null, completed: (prog?.completed ?? {}) as Record<string, boolean> }, Date.now()),
        exercise: doc ? { id: asked, title: doc.title, chapter: "Exercice de ton prof", instr: textToHtml(doc.instr), lang: doc.lang, starter: doc.starter, custom: true } : null,
        code: doc ? sub?.code ?? doc.starter : null,
        work: sub ? { passed: sub.passed, attempts: sub.attempts ?? 0, pasted: sub.pasted } : null,
        ...(await comments(asked)),
      },
      { headers: { "cache-control": "no-store" } },
    );
  }
  const exerciseId = asked && findExerciseEntry(asked) ? asked : u?.live?.exerciseId ?? null;
  const entry = exerciseId ? findExerciseEntry(exerciseId) : undefined;
  const flat = entry ? findChapterEntry(entry.chapterId) : undefined;
  const ex = flat?.chapter.exercises.find((e) => e.id === exerciseId);
  const completed = (prog?.completed ?? {}) as Record<string, boolean>;
  const name = pref?.name || u?.name || "Élève";
  return Response.json(
    {
      now: Date.now(),
      card: liveCard({ id: a.student.toHexString(), name, live: u?.live ?? null, completed }, Date.now()),
      exercise: ex && flat ? { id: ex.id, title: ex.title, chapter: flat.chapter.title, instr: ex.instr, lang: langKeyFor(flat.phase.id), starter: ex.starter } : null,
      code: ex ? (prog?.code as Record<string, string> | undefined)?.[ex.id] ?? ex.starter : null,
      ...(exerciseId ? await comments(exerciseId) : { notes: [], general: [] }),
    },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: Request, context: { params: Promise<{ id: string; studentId: string }> }) {
  const a = await access(context);
  if (a instanceof Response) return a;
  if (!rateLimit(`note:${a.me.toHexString()}`, 60, 10 * 60_000)) return error(429, "Trop de commentaires d’un coup");
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    // corps invalide
  }
  const note = cleanNote(body);
  const known = note && (isCustomId(note.exerciseId) ? await collections().customExercises.findOne({ _id: new ObjectId(customObjectId(note.exerciseId)) }, { projection: { title: 1 } }) : findExerciseEntry(note.exerciseId));
  if (!note || !known) return error(400, "Commentaire invalide (300 caractères au plus, sur une ligne du code)");
  const doc = { _id: new ObjectId(), classId: a.cls._id, studentId: a.student, teacherId: a.me, ...note, createdAt: new Date(), readAt: null };
  await collections().liveNotes.insertOne(doc);
  const custom = isCustomId(note.exerciseId);
  notify([a.student], "commentaires", {
    title: "Ton prof a commenté ton code",
    body: note.text,
    url: custom ? `/eleve/exercice/${encodeURIComponent(note.exerciseId)}` : `/chapitre/${findExerciseEntry(note.exerciseId)!.chapterId}`,
    tag: `note:${note.exerciseId}`,
  });
  return Response.json({ id: doc._id.toHexString() }, { status: 201 });
}
