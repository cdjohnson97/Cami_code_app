import type { Document, ObjectId } from "mongodb";
import { ACCENTS, searchPattern, type AccountPage, type AccountQuery, type AccountRow, type Role } from "@/lib/adminAccounts";
import { exerciseStats, hardestExercises, type ExerciseStat, type LearnerProgress } from "@/lib/adminStats";
import { allChapters, completedCount, totalExerciseCount } from "@/lib/progress";
import { collections } from "./mongo";

// Les pages admin, pour des milliers de comptes : la base cherche, trie et découpe ; seules les 25 lignes affichées
// arrivent ici. Réservé aux routes et pages qui ont déjà vérifié le rôle admin.

const roleFilter = (role: Role | null): Document => (role === "student" ? { role: { $in: [null, "student"] } } : role ? { role } : {});

/** Combien de comptes par rôle (un compte sans rôle est un élève). */
export async function countRoles(): Promise<Record<Role, number>> {
  const groups = await collections().users.aggregate<{ _id: string | null; n: number }>([{ $group: { _id: "$role", n: { $sum: 1 } } }]).toArray();
  const counts: Record<Role, number> = { student: 0, teacher: 0, admin: 0 };
  for (const g of groups) counts[g._id === "teacher" || g._id === "admin" ? g._id : "student"] += g.n;
  return counts;
}

const pairs = (field: string) => ({ $objectToArray: { $ifNull: [field, {}] } });

/** Ce qu'il faut ajouter à chaque compte pour le trier. Tout se passe dans la base. */
export function sortStages(sort: AccountQuery["sort"]): Document[] {
  if (sort === "new") return [{ $sort: { _id: -1 } }]; // un identifiant commence par sa date de création
  if (sort === "name") {
    const plain = Object.entries(ACCENTS).reduce<unknown>(
      (text, [to, from]) => [...from, ...from.toUpperCase()].reduce<unknown>((input, find) => ({ $replaceAll: { input, find, replacement: to } }), text),
      { $ifNull: [{ $first: "$pref.name" }, "$name", "$email", ""] },
    );
    return [
      { $lookup: { from: "preferences", localField: "_id", foreignField: "_id", pipeline: [{ $project: { name: 1 } }], as: "pref" } },
      { $set: { key: { $toLower: plain } } },
      { $sort: { key: 1, _id: 1 } },
    ];
  }
  const ids = allChapters().flatMap((c) => c.chapter.exercises.map((e) => e.id));
  const key = sort === "recent" ? "$updatedAt" : { $size: { $filter: { input: pairs("$completed"), as: "d", cond: { $and: ["$$d.v", { $in: ["$$d.k", ids] }] } } } };
  return [
    { $lookup: { from: "progress", localField: "_id", foreignField: "_id", pipeline: [{ $project: { key } }], as: "prog" } },
    { $set: { key: { $first: "$prog.key" } } },
    { $sort: { key: -1, _id: -1 } }, // sans progression : à la fin
  ];
}

export async function listAccounts({ q, role, sort, page, size }: AccountQuery): Promise<AccountPage> {
  const { users, preferences, progress, classes } = collections();
  const filter = roleFilter(role);
  if (q) {
    const like = { $regex: searchPattern(q), $options: "i" };
    // Le prénom choisi dans l'app est à part, dans les préférences.
    const named = await preferences.find({ name: like }, { projection: { _id: 1 } }).limit(1000).toArray();
    filter.$or = [{ name: like }, { email: like }, { _id: { $in: named.map((n) => n._id) } }];
  }
  const [total, counts] = await Promise.all([users.countDocuments(filter), countRoles()]);
  const pages = Math.max(1, Math.ceil(total / size));
  const at = Math.min(page, pages);
  const docs = await users
    .aggregate<{ _id: ObjectId; name?: string | null; email?: string | null; role?: Role }>([
      { $match: filter },
      { $project: { name: 1, email: 1, role: 1 } }, // ni mot de passe haché ni le reste
      ...sortStages(sort),
      { $skip: (at - 1) * size },
      { $limit: size },
      { $project: { name: 1, email: 1, role: 1 } },
    ])
    .toArray();

  const ids = docs.map((d) => d._id);
  const [prefs, progs, cls] = await Promise.all([
    preferences.find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray(),
    progress.find({ _id: { $in: ids } }, { projection: { completed: 1, streak: 1, bestStreak: 1, updatedAt: 1 } }).toArray(),
    classes.find({ "members.userId": { $in: ids } }, { projection: { name: 1, members: 1 } }).toArray(),
  ]);
  const nameOf = new Map(prefs.map((p) => [p._id.toHexString(), p.name]));
  const progOf = new Map(progs.map((p) => [p._id.toHexString(), p]));
  const classesOf = new Map<string, AccountRow["classes"]>();
  for (const c of cls)
    for (const m of c.members ?? []) {
      const id = m.userId.toHexString();
      classesOf.set(id, [...(classesOf.get(id) ?? []), { id: c._id.toHexString(), name: c.name, role: m.role }]);
    }
  const course = totalExerciseCount();
  return {
    users: docs.map((u) => {
      const id = u._id.toHexString();
      const p = progOf.get(id);
      const done = completedCount(p?.completed ?? {});
      return {
        id,
        name: nameOf.get(id) || u.name || null,
        email: u.email ?? null,
        role: u.role ?? "student",
        done,
        pct: Math.round((done / course) * 100),
        streak: p?.streak ?? 0,
        bestStreak: p?.bestStreak ?? 0,
        updatedAt: p?.updatedAt ? new Date(p.updatedAt).toISOString() : null,
        classes: classesOf.get(id) ?? [],
      };
    }),
    total,
    page: at,
    pages,
    counts,
  };
}

/** Le code des seuls exercices pas encore réussis : c'est tout ce qu'il faut pour voir où ça bloque, et c'est bien plus léger. */
export const UNFINISHED_CODE = {
  $arrayToObject: {
    $filter: {
      input: pairs("$code"),
      as: "c",
      cond: { $not: [{ $in: ["$$c.k", { $map: { input: { $filter: { input: pairs("$completed"), as: "d", cond: "$$d.v" } }, as: "d", in: "$$d.k" } }] }] },
    },
  },
};

export type Overview = { counts: Record<Role, number>; avgPct: number; finished: number; hardest: ExerciseStat[] };
const OVERVIEW_MS = 2 * 60_000;
let cached: { at: number; value: Promise<Overview> } | null = null;

/** Les chiffres du haut de la page admin, gardés deux minutes : les recalculer relit la progression de tout le monde. */
export function overview(now = Date.now()): Promise<Overview> {
  if (!cached || now - cached.at > OVERVIEW_MS) {
    const value = computeOverview();
    const mine = (cached = { at: now, value });
    value.catch(() => cached === mine && (cached = null)); // une panne ne se garde pas
  }
  return cached.value;
}

async function computeOverview(): Promise<Overview> {
  const { users, progress } = collections();
  const [counts, staff, docs] = await Promise.all([
    countRoles(),
    users.find({ role: { $in: ["teacher", "admin"] } }, { projection: { _id: 1 } }).toArray(),
    progress.aggregate<LearnerProgress & { _id: ObjectId }>([{ $project: { completed: 1, passAttempts: 1, usedSolution: 1, usedPaste: 1, code: UNFINISHED_CODE } }]).toArray(),
  ]);
  const notStudent = new Set(staff.map((s) => s._id.toHexString()));
  const course = totalExerciseCount();
  const pcts = docs.filter((d) => !notStudent.has(d._id.toHexString())).map((d) => Math.round((completedCount(d.completed ?? {}) / course) * 100));
  return {
    counts,
    avgPct: counts.student ? Math.round(pcts.reduce((a, b) => a + b, 0) / counts.student) : 0,
    finished: pcts.filter((p) => p === 100).length,
    hardest: hardestExercises(exerciseStats(docs), 10),
  };
}
