import { currentUserId } from "@/lib/app/requestUser";
import { ObjectId } from "mongodb";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";
import { isPlainObject } from "@/lib/cloud/shape";
import { checkAdminAccess } from "@/app/admin/access";
import { disconnect } from "@/lib/cloud/relay";
import { makeCode } from "@/lib/classCode";
import { rateLimit } from "@/lib/rateLimit";

const error = (status: number, message: string) => Response.json({ error: message }, { status });

async function currentUser() {
  if (!cloudEnabled) return null;
  const id = await currentUserId(); // session du site ou jeton d'appli
  return id && ObjectId.isValid(id) ? new ObjectId(id) : null;
}

type ClassMember = { userId: ObjectId; role: "teacher" | "student" };

export type ClassDoc = {
  _id: ObjectId;
  code: string;
  name: string;
  teacherId: ObjectId;
  members: ClassMember[];
  createdAt: Date;
};

// GET : mes classes (enseignant/admin) ou ma classe (élève)
// Admin voit toutes les classes.
export async function GET() {
  const userId = await currentUser();
  if (!userId) return error(401, "Non connecté");

  const { users, classes, preferences } = collections();
  const me = await users.findOne({ _id: userId }, { projection: { role: 1, classId: 1 } });
  const role = me?.role ?? "student";

  if (role === "admin") {
    // La base compte les membres : leurs listes ne voyagent pas.
    const docs = await classes
      .find({}, { projection: { code: 1, name: 1, teacherId: 1, memberCount: { $size: { $ifNull: ["$members", []] } } } })
      .sort({ createdAt: -1 })
      .toArray();
    // Le ou la prof de chaque classe (null : pas encore confiée, l'admin la garde en attendant).
    const owners = docs.map((d) => d.teacherId);
    const [profs, names] = await Promise.all([
      users.find({ _id: { $in: owners }, role: "teacher" }, { projection: { name: 1, email: 1 } }).toArray(),
      preferences.find({ _id: { $in: owners } }, { projection: { name: 1 } }).toArray(),
    ]);
    const teacherOf = (id: ObjectId) => {
      const t = profs.find((u) => u._id.equals(id));
      return t ? { id: id.toHexString(), name: names.find((n) => n._id.equals(id))?.name || t.name || t.email || "Prof" } : null;
    };
    return Response.json({
      classes: docs.map((d) => ({
        teacher: teacherOf(d.teacherId),
        id: d._id.toHexString(),
        code: d.code,
        name: d.name,
        memberCount: (d as unknown as { memberCount: number }).memberCount,
      })),
    });
  }

  if (role === "teacher") {
    // Classes où l'utilisateur est propriétaire OU membre enseignant
    const docs = await classes.find({
      $or: [{ teacherId: userId }, { "members.userId": userId }],
    }).sort({ createdAt: -1 }).toArray();
    return Response.json({
      classes: docs.map((d) => ({
        id: d._id.toHexString(),
        code: d.code,
        name: d.name,
        memberCount: (d.members ?? []).length,
      })),
    });
  }

  // Élève : sa classe via users.classId (rétro-compatible) ou members
  if (!me?.classId) return Response.json({ class: null });
  const cls = await classes.findOne({ _id: me.classId }, { projection: { code: 1, name: 1 } });
  return Response.json({ class: cls ? { id: cls._id.toHexString(), code: cls.code, name: cls.name } : null });
}

// POST : créer une classe (admin uniquement) OU rejoindre une classe (élève via code)
//      OU ajouter/retirer un membre d'une classe (admin uniquement)
export async function POST(request: Request) {
  const userId = await currentUser();
  if (!userId) return error(401, "Non connecté");

  const raw = await request.text();
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return error(400, "JSON invalide");
  }
  if (!isPlainObject(body)) return error(400, "Format invalide");

  const { users, classes } = collections();
  const me = await users.findOne({ _id: userId }, { projection: { role: 1 } });
  const role = me?.role ?? "student";

  // ---------- Admin : ajouter un membre à une classe ----------
  if (role === "admin" && body.action === "addMember") {
    const classId = typeof body.classId === "string" ? body.classId : "";
    const userIdToAdd = typeof body.userId === "string" ? body.userId : "";
    const memberRole = body.memberRole === "teacher" ? "teacher" : "student";

    if (!ObjectId.isValid(classId) || !ObjectId.isValid(userIdToAdd)) {
      return error(400, "ID de classe ou d'utilisateur invalide");
    }

    const cls = await classes.findOne({ _id: new ObjectId(classId) });
    if (!cls) return error(404, "Classe introuvable");

    const already = cls.members?.some((m) => m.userId.toHexString() === userIdToAdd);
    if (already) return error(400, "L'utilisateur est déjà membre de cette classe");

    await classes.updateOne(
      { _id: new ObjectId(classId) },
      { $push: { members: { userId: new ObjectId(userIdToAdd), role: memberRole } } }
    );

    // Mettre à jour classId sur l'utilisateur (champ legacy, un seul pour l'élève)
    if (memberRole === "student") {
      await users.updateOne({ _id: new ObjectId(userIdToAdd) }, { $set: { classId: new ObjectId(classId) } });
    }

    return Response.json({ ok: true });
  }

  // ---------- Admin : retirer un membre d'une classe ----------
  if (role === "admin" && body.action === "removeMember") {
    const classId = typeof body.classId === "string" ? body.classId : "";
    const userIdToRemove = typeof body.userId === "string" ? body.userId : "";

    if (!ObjectId.isValid(classId) || !ObjectId.isValid(userIdToRemove)) {
      return error(400, "ID de classe ou d'utilisateur invalide");
    }

    const cls = await classes.findOne({ _id: new ObjectId(classId) }, { projection: { teacherId: 1 } });
    if (cls?.teacherId.toHexString() === userIdToRemove) {
      return error(400, "C'est le ou la prof de cette classe. Confie d'abord la classe à quelqu'un d'autre.");
    }

    await classes.updateOne(
      { _id: new ObjectId(classId) },
      { $pull: { members: { userId: new ObjectId(userIdToRemove) } } }
    );
    // Sans ça, l'élève retiré·e voyait encore la classe dans son espace (lu via users.classId).
    await users.updateOne(
      { _id: new ObjectId(userIdToRemove), classId: new ObjectId(classId) },
      { $unset: { classId: "" } }
    );
    disconnect(userIdToRemove, classId);

    return Response.json({ ok: true });
  }

  // ---------- Enseignant·e propriétaire : retirer un·e élève de sa classe ----------
  if (role === "teacher" && body.action === "removeMember") {
    const classId = typeof body.classId === "string" ? body.classId : "";
    const userIdToRemove = typeof body.userId === "string" ? body.userId : "";
    if (!ObjectId.isValid(classId) || !ObjectId.isValid(userIdToRemove)) {
      return error(400, "ID de classe ou d'utilisateur invalide");
    }
    const cls = await classes.findOne({ _id: new ObjectId(classId) });
    if (!cls) return error(404, "Classe introuvable");
    if (cls.teacherId.toHexString() !== userId.toHexString()) return error(403, "Ce n'est pas ta classe");
    const member = cls.members?.find((m) => m.userId.toHexString() === userIdToRemove);
    if (!member) return error(404, "Ce compte n'est pas membre de la classe");
    // Un·e enseignant·e ne retire que des élèves : les co-enseignant·es passent par un admin.
    if (member.role !== "student") return error(403, "Seul un admin peut retirer un·e enseignant·e");

    await classes.updateOne({ _id: cls._id }, { $pull: { members: { userId: new ObjectId(userIdToRemove) } } });
    await users.updateOne(
      { _id: new ObjectId(userIdToRemove), classId: cls._id },
      { $unset: { classId: "" } }
    );
    disconnect(userIdToRemove, classId);
    return Response.json({ ok: true });
  }

  // ---------- Admin uniquement : créer une classe et la confier à un·e prof ----------
  if (body.action === "create") {
    if (role !== "admin") return error(403, "Seul un administrateur peut créer une classe.");
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 60) return error(400, "Nom de classe invalide (1-60 caractères)");

    let teacherId = userId; // pas encore de prof : l'admin la garde en attendant
    if (body.teacherId) {
      const asked = typeof body.teacherId === "string" && ObjectId.isValid(body.teacherId) ? new ObjectId(body.teacherId) : null;
      const teacher = asked && (await users.findOne({ _id: asked }, { projection: { role: 1 } }));
      if (!asked || teacher?.role !== "teacher") return error(400, "Choisis un compte enseignant");
      teacherId = asked;
    }

    let codeExpiresAt: Date | undefined;
    if (body.codeExpiresAt !== undefined && body.codeExpiresAt !== null) {
      const d = new Date(body.codeExpiresAt as string);
      if (isNaN(d.getTime())) return error(400, "Date d'expiration invalide");
      codeExpiresAt = d;
    }

    let maxStudents: number | undefined;
    if (body.maxStudents !== undefined && body.maxStudents !== null) {
      const n = Number(body.maxStudents);
      if (!Number.isInteger(n) || n < 1) return error(400, "maxStudents doit être un entier positif");
      maxStudents = n;
    }

    let code: string;
    let attempts = 0;
    do {
      code = makeCode();
      attempts++;
    } while ((await classes.findOne({ code })) && attempts < 10);
    if (attempts >= 10) return error(500, "Impossible de générer un code unique");

    const result = await classes.insertOne({
      _id: new ObjectId(),
      code,
      name,
      teacherId,
      members: [{ userId: teacherId, role: "teacher" }],
      createdAt: new Date(),
      ...(codeExpiresAt ? { codeExpiresAt } : {}),
      ...(maxStudents ? { maxStudents } : {}),
    });
    return Response.json({ ok: true, class: { id: result.insertedId.toHexString(), code, name } });
  }

  // ---------- Élève : rejoindre une classe avec un code ----------
  if (body.action === "join" && typeof body.code === "string") {
    // Rôle relu en base (plus haut) : un·e enseignant·e qui scanne son propre QR code ne doit
    // pas devenir élève de sa classe.
    if (role !== "student") return error(403, "Seuls les comptes élèves peuvent rejoindre une classe avec un code.");
    const code = body.code.trim().toUpperCase();
    if (!code) return error(400, "Code d'invitation requis");

    // Assez pour se tromper, pas pour essayer des codes au hasard.
    if (!rateLimit(`join:${userId.toHexString()}`, 15, 15 * 60_000)) return error(429, "Trop d’essais : attends quelques minutes.");
    const cls = await classes.findOne({ code });
    if (!cls) return error(404, "Code d'invitation inconnu");

    // Vérifier expiration du code
    if (cls.codeExpiresAt && new Date(cls.codeExpiresAt) < new Date()) {
      return error(403, "Ce code d'invitation a expiré");
    }

    // Vérifier limite d'élèves
    if (cls.maxStudents) {
      const studentCount = (cls.members ?? []).filter((m) => m.role === "student").length;
      if (studentCount >= cls.maxStudents) {
        return error(403, "Cette classe a atteint le nombre maximal d'élèves");
      }
    }

    const alreadyMember = cls.members?.some((m) => m.userId.toHexString() === userId.toHexString());
    if (!alreadyMember) {
      await classes.updateOne(
        { _id: cls._id },
        { $push: { members: { userId, role: "student" } } }
      );
    }
    await users.updateOne({ _id: userId }, { $set: { classId: cls._id } });

    return Response.json({
      ok: true,
      alreadyMember: !!alreadyMember,
      class: { id: cls._id.toHexString(), code: cls.code, name: cls.name },
    });
  }

  return error(400, "Action inconnue");
}
