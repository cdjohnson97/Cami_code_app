import { currentUserId } from "@/lib/app/requestUser";
import { ObjectId } from "mongodb";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";
import { checkAdminAccess } from "@/app/admin/access";

const error = (status: number, message: string) => Response.json({ error: message }, { status });

// GET /api/classes/[id] — détail d'une classe avec ses membres (admin ou membre de la classe)
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!cloudEnabled) return error(403, "Backend non configuré");

  const userId = await currentUserId(); // session du site ou jeton d'appli
  if (!userId || !ObjectId.isValid(userId)) return error(401, "Non connecté");

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return error(400, "ID de classe invalide");

  const { users, classes } = collections();

  const cls = await classes.findOne({ _id: new ObjectId(id) });
  if (!cls) return error(404, "Classe introuvable");

  const me = await users.findOne({ _id: new ObjectId(userId) }, { projection: { role: 1, classId: 1 } });
  const role = me?.role ?? "student";

  // Seul l'admin, le teacherId, ou un membre peut voir le détail
  const isMember = cls.members?.some((m) => m.userId.toHexString() === userId);
  if (role !== "admin" && cls.teacherId.toHexString() !== userId && !isMember) {
    return error(403, "Accès refusé");
  }

  const memberIds = (cls.members ?? []).map((m) => m.userId);
  const memberDocs = await users.find({ _id: { $in: memberIds } }, { projection: { name: 1, email: 1, role: 1 } }).toArray();
  const membersById = new Map(memberDocs.map((u) => [u._id.toHexString(), u]));

  const members = (cls.members ?? []).map((m) => {
    const u = membersById.get(m.userId.toHexString());
    return {
      userId: m.userId.toHexString(),
      role: m.role,
      name: u?.name ?? null,
      email: u?.email ?? null,
    };
  });

  return Response.json({
    id: cls._id.toHexString(),
    code: cls.code,
    name: cls.name,
    teacherId: cls.teacherId.toHexString(),
    members,
  });
}

// DELETE /api/classes/[id] — supprimer une classe (admin uniquement)
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!cloudEnabled) return error(403, "Backend non configuré");

  const access = await checkAdminAccess();
  if (!access.ok) return error(403, access.message);

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return error(400, "ID de classe invalide");

  const { classes, users } = collections();

  const cls = await classes.findOne({ _id: new ObjectId(id) });
  if (!cls) return error(404, "Classe introuvable");

  // Retirer classId des élèves qui appartiennent à cette classe
  const studentIds = (cls.members ?? [])
    .filter((m) => m.role === "student")
    .map((m) => m.userId);

  if (studentIds.length > 0) {
    await users.updateMany(
      { _id: { $in: studentIds } },
      { $unset: { classId: "" } }
    );
  }

  await classes.deleteOne({ _id: new ObjectId(id) });
  return Response.json({ ok: true });
}

// PATCH /api/classes/[id] — réglages d'une classe : nom, expiration du code, nombre max d'élèves,
// nouveau code d'invitation : admin, ou l'enseignant·e propriétaire (rôle relu en base). `teacherId` (confier la
// classe à un·e autre prof) : admin uniquement.
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!cloudEnabled) return error(403, "Backend non configuré");

  const userId = await currentUserId(); // session du site ou jeton d'appli
  if (!userId || !ObjectId.isValid(userId)) return error(401, "Non connecté");

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return error(400, "ID de classe invalide");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error(400, "JSON invalide");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return error(400, "Format invalide");

  const { classes, users } = collections();
  const cls = await classes.findOne({ _id: new ObjectId(id) });
  if (!cls) return error(404, "Classe introuvable");

  const me = await users.findOne({ _id: new ObjectId(userId) }, { projection: { role: 1 } });
  const role = me?.role ?? "student";
  const isOwner = role === "teacher" && cls.teacherId.toHexString() === userId;
  if (role !== "admin" && !isOwner) return error(403, "Seul·e l'enseignant·e de la classe ou un admin peut la modifier");

  const set: Record<string, unknown> = {};
  const unset: Record<string, ""> = {};
  const b = body as Record<string, unknown>;

  if (b.name !== undefined) {
    const name = typeof b.name === "string" ? b.name.trim() : "";
    if (!name || name.length > 60) return error(400, "Nom de classe invalide (1-60 caractères)");
    set.name = name;
  }

  if (b.teacherId !== undefined) {
    if (role !== "admin") return error(403, "Seul un administrateur peut changer le ou la prof d'une classe");
    const asked = typeof b.teacherId === "string" && ObjectId.isValid(b.teacherId) ? new ObjectId(b.teacherId) : null;
    const teacher = asked && (await users.findOne({ _id: asked }, { projection: { role: 1 } }));
    if (!asked || teacher?.role !== "teacher") return error(400, "Choisis un compte enseignant");
    set.teacherId = asked;
    // La nouvelle personne remplace l'ancienne dans les membres ; les autres ne bougent pas.
    set.members = [{ userId: asked, role: "teacher" }, ...(cls.members ?? []).filter((m) => !m.userId.equals(asked) && !m.userId.equals(cls.teacherId))];
  }

  if (b.codeExpiresAt === null || b.codeExpiresAt === "") {
    unset.codeExpiresAt = "";
  } else if (b.codeExpiresAt !== undefined) {
    const d = new Date(b.codeExpiresAt as string);
    if (isNaN(d.getTime())) return error(400, "Date d'expiration invalide");
    set.codeExpiresAt = d;
  }

  if (b.maxStudents === null || b.maxStudents === "") {
    unset.maxStudents = "";
  } else if (b.maxStudents !== undefined) {
    const n = Number(b.maxStudents);
    if (!Number.isInteger(n) || n < 1 || n > 1000) return error(400, "Le nombre maximal d'élèves doit être un entier entre 1 et 1000");
    set.maxStudents = n;
  }

  if (b.regenerateCode === true) {
    let code = "";
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = makeCode();
      if (!(await classes.findOne({ code: candidate }, { projection: { _id: 1 } }))) {
        code = candidate;
        break;
      }
    }
    if (!code) return error(500, "Impossible de générer un code unique");
    set.code = code;
  }

  if (Object.keys(set).length === 0 && Object.keys(unset).length === 0) return error(400, "Aucun champ à modifier");

  await classes.updateOne(
    { _id: cls._id },
    { ...(Object.keys(set).length ? { $set: set } : {}), ...(Object.keys(unset).length ? { $unset: unset } : {}) }
  );
  const updated = await classes.findOne({ _id: cls._id });
  return Response.json({
    ok: true,
    class: {
      id: id,
      name: updated?.name ?? cls.name,
      code: updated?.code ?? cls.code,
      codeExpiresAt: updated?.codeExpiresAt ? new Date(updated.codeExpiresAt).toISOString() : null,
      maxStudents: updated?.maxStudents ?? null,
    },
  });
}

// Codes d'invitation : 6 majuscules/chiffres sans caractères ambigus (même alphabet que la création).
function makeCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}
