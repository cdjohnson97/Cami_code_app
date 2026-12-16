import { ObjectId } from "mongodb";
import { currentUserId } from "@/lib/app/requestUser";
import { cloudEnabled } from "./config";
import { collections, type CustomExerciseDoc } from "./mongo";
import { customObjectId, devoirWhen, isCustomId, type CustomState } from "@/lib/devoirs";
import { findExerciseEntry } from "@/lib/staffExercises";

// Accès MongoDB pour les exercices écrits par les profs (lib/customExercise.ts).

const oid = (id: string) => new ObjectId(customObjectId(id));

/** Titres des exercices de prof cités (ids `custom:…`). */
export async function customTitles(ids: string[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter(isCustomId))];
  if (!wanted.length) return new Map();
  const docs = await collections().customExercises.find({ _id: { $in: wanted.map(oid) } }, { projection: { title: 1 } }).toArray();
  return new Map(docs.map((d) => [`custom:${d._id.toHexString()}`, d.title]));
}

/** Titre et chapitre affichés pour n'importe quel exercice d'un devoir. */
export function exerciseLabel(id: string, titles: Map<string, string>) {
  if (isCustomId(id)) return { id, title: titles.get(id) ?? "Exercice supprimé", chapterTitle: "Exercice de ton prof", chapterId: null as string | null, custom: true };
  const e = findExerciseEntry(id);
  return { id, title: e?.exerciseTitle ?? id, chapterTitle: e?.chapterTitle ?? "", chapterId: e?.chapterId ?? null, custom: false };
}

/** Où en est chaque élève sur les exercices de prof cités : élève → (exercice → état). */
export async function customStates(ids: string[], studentIds: ObjectId[]): Promise<Map<string, Record<string, CustomState>>> {
  const wanted = [...new Set(ids.filter(isCustomId))];
  const out = new Map<string, Record<string, CustomState>>();
  if (!wanted.length || !studentIds.length) return out;
  const subs = await collections().customSubmissions.find({ exerciseId: { $in: wanted.map(oid) }, studentId: { $in: studentIds } }).toArray();
  for (const s of subs) {
    const key = s.studentId.toHexString();
    const map = out.get(key) ?? {};
    map[`custom:${s.exerciseId.toHexString()}`] = { passed: s.passed, passedAt: s.passedAt?.getTime() ?? null, started: true, pasted: s.pasted, attempts: s.attempts ?? 0 };
    out.set(key, map);
  }
  return out;
}

/** Ce que voit l'élève : pas la solution, et rien des tests cachés. */
export function publicView(d: CustomExerciseDoc) {
  return {
    id: `custom:${d._id.toHexString()}`,
    title: d.title,
    instr: d.instr,
    lang: d.lang,
    starter: d.starter,
    tests: d.tests.map((t) => (t.hidden ? { hidden: true as const } : { hidden: false as const, call: t.call, expected: t.expected })),
  };
}

/** L'enseignant·e (ou admin) connecté·e, ou un code d'erreur HTTP. Rôle relu en base. */
export async function teacherId(): Promise<ObjectId | number> {
  if (!cloudEnabled) return 404;
  const id = await currentUserId();
  if (!id || !ObjectId.isValid(id)) return 401;
  const me = await collections().users.findOne({ _id: new ObjectId(id) }, { projection: { role: 1 } });
  return me?.role === "teacher" || me?.role === "admin" ? new ObjectId(id) : 403;
}

/** L'exercice et ce que l'utilisateur·rice a le droit d'en faire. */
export async function access(rawId: string) {
  if (!cloudEnabled) return { status: 404 as const };
  const id = decodeURIComponent(rawId);
  if (!isCustomId(id)) return { status: 400 as const };
  const userId = await currentUserId();
  if (!userId || !ObjectId.isValid(userId)) return { status: 401 as const };
  const { customExercises, users, devoirs, classChallenges } = collections();
  const me = new ObjectId(userId);
  const [doc, user] = await Promise.all([
    customExercises.findOne({ _id: new ObjectId(customObjectId(id)) }),
    users.findOne({ _id: me }, { projection: { role: 1, classId: 1 } }),
  ]);
  if (!doc) return { status: 404 as const };
  if (doc.teacherId.equals(me) || user?.role === "admin") return { status: 200 as const, doc, id, me, owner: true };
  if (!user?.classId) return { status: 403 as const };
  const devoir = await devoirs.findOne({ classId: user.classId, exerciseIds: id }, { sort: { startAt: 1 } });
  if (!devoir) {
    // Pas dans un devoir : il peut être (ou avoir été) le défi de la semaine de sa classe.
    const defi = await classChallenges.findOne({ classId: user.classId, exerciseId: id }, { projection: { _id: 1 } });
    return defi ? { status: 200 as const, doc, id, me, owner: false } : { status: 403 as const };
  }
  const when = devoirWhen({ dueDate: devoir.dueDate?.toISOString() ?? null, startAt: devoir.startAt?.toISOString() ?? null, endAt: devoir.endAt?.toISOString() ?? null }, Date.now());
  if (when.phase === "upcoming") return { status: 423 as const, when: when.text };
  return { status: 200 as const, doc, id, me, owner: false };
}
