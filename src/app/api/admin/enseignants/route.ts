import { ObjectId } from "mongodb";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";
import { checkAdminAccess } from "@/app/admin/access";
import { isValidEmail, normalizeEmail, passwordProblem } from "@/lib/credentials";
import { generatePassword, hashPassword, makePasswordSalt } from "@/lib/passwordHash";

// Comptes enseignants, créés directement par un admin (2026-12-14).
// GET  : la liste des enseignant·e·s avec leurs classes et leur nombre d'élèves.
// POST : { name, email, password? } crée un compte email/mot de passe au rôle "teacher" (mot de passe
//        généré s'il est vide, renvoyé UNE fois pour être transmis) ; si l'email existe déjà,
//        409 avec `existing`, puis { email, promote: true } donne le rôle enseignant à ce compte.

const error = (status: number, message: string, extra?: object) => Response.json({ error: message, ...extra }, { status });

export async function GET() {
  if (!cloudEnabled) return error(403, "Backend non configuré");
  const access = await checkAdminAccess();
  if (!access.ok) return error(403, access.message);
  const { users, classes } = collections();
  const [teachers, cls] = await Promise.all([
    users.find({ role: "teacher" }, { projection: { name: 1, email: 1, createdAt: 1, passwordHash: 1 } }).sort({ _id: -1 }).toArray(),
    classes
      .aggregate<{ _id: ObjectId; name: string; teacherId?: ObjectId; students: number }>([
        { $project: { name: 1, teacherId: 1, students: { $size: { $filter: { input: { $ifNull: ["$members", []] }, as: "m", cond: { $eq: ["$$m.role", "student"] } } } } } },
      ])
      .toArray(),
  ]);
  return Response.json(
    {
      teachers: teachers.map((t) => {
        const own = cls.filter((c) => c.teacherId?.equals(t._id));
        return {
          id: t._id.toHexString(),
          name: t.name ?? null,
          email: t.email ?? null,
          createdAt: (t.createdAt ?? t._id.getTimestamp()).toISOString(),
          withPassword: !!t.passwordHash,
          classes: own.map((c) => ({ id: c._id.toHexString(), name: c.name })),
          students: own.reduce((n, c) => n + c.students, 0),
        };
      }),
    },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!cloudEnabled) return error(403, "Backend non configuré");
  const access = await checkAdminAccess();
  if (!access.ok) return error(403, access.message);
  const body = (await request.json().catch(() => null)) as { name?: unknown; email?: unknown; password?: unknown; promote?: unknown } | null;
  if (!body) return error(400, "JSON invalide");

  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) return error(400, "Adresse email invalide.");
  const { users } = collections();
  const existing = await users.findOne({ email }, { projection: { name: 1, role: 1 } });

  if (body.promote === true) {
    if (!existing) return error(404, "Aucun compte avec cette adresse.");
    if (existing.role === "admin") return error(400, "Ce compte est admin : il a déjà accès à tout.");
    await users.updateOne({ _id: existing._id }, { $set: { role: "teacher" } });
    return Response.json({ ok: true, promoted: true, id: existing._id.toHexString() });
  }

  const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
  if (!name) return error(400, "Donne le nom de l'enseignant·e.");
  if (existing) {
    return error(409, "Un compte existe déjà avec cette adresse.", { existing: { name: existing.name ?? null, role: existing.role ?? "student" } });
  }
  const typed = typeof body.password === "string" ? body.password : "";
  const password = typed || generatePassword();
  const problem = passwordProblem(password);
  if (problem) return error(400, problem);
  const salt = makePasswordSalt();
  const _id = new ObjectId();
  await users.insertOne({
    _id,
    email,
    name,
    role: "teacher",
    passwordHash: await hashPassword(password, salt),
    passwordSalt: salt,
    createdAt: new Date(),
  });
  return Response.json({ ok: true, id: _id.toHexString(), email, name, password: typed ? null : password });
}
