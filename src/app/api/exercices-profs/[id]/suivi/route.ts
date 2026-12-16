import { ObjectId } from "mongodb";
import { access } from "@/lib/cloud/customs";
import { collections } from "@/lib/cloud/mongo";
import { studentIds, studentRows } from "@/lib/cloud/suivi";
import { participationNote } from "@/lib/participation";

// GET /api/exercices-profs/[id]/suivi : qui a fait cet exercice, dans chaque classe qui l'a reçu (devoir ou défi), avec
// la note de participation. Propriétaire de l'exercice (ses classes) ou admin.

const error = (status: number, message: string) => Response.json({ error: message }, { status });

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const a = await access((await context.params).id);
  if (a.status !== 200 || !a.owner) return error(a.status === 200 ? 403 : a.status, "Accès refusé");
  const { devoirs, classes, classChallenges, users, liveNotes } = collections();
  const [devs, defis, viewer] = await Promise.all([
    devoirs.find({ exerciseIds: a.id }).sort({ createdAt: -1 }).toArray(),
    classChallenges.find({ exerciseId: a.id }).sort({ createdAt: -1 }).toArray(),
    users.findOne({ _id: a.me }, { projection: { role: 1 } }),
  ]);
  const ids = [...new Set([...devs, ...defis].map((d) => d.classId.toHexString()))].map((x) => new ObjectId(x));
  const list = await classes.find({ _id: { $in: ids }, ...(viewer?.role === "admin" ? {} : { teacherId: a.me }) }).sort({ name: 1 }).toArray();
  const out = await Promise.all(
    list.map(async (cls) => {
      const d = devs.find((x) => x.classId.equals(cls._id)); // le devoir le plus récent donne la date limite
      const defi = defis.find((x) => x.classId.equals(cls._id));
      const members = studentIds(cls);
      const [rows, notes] = await Promise.all([
        studentRows(members, { exerciseId: a.id, exerciseIds: [a.id], dueDate: d?.dueDate ?? null, startAt: d?.startAt ?? null, endAt: d?.endAt ?? defi?.endAt ?? null }),
        liveNotes.find({ exerciseId: a.id, studentId: { $in: members } }, { projection: { studentId: 1 } }).toArray(),
      ]);
      return {
        id: cls._id.toHexString(),
        name: cls.name,
        given: d ? d.title : "Défi de la semaine",
        deadline: (d?.endAt ?? d?.dueDate ?? defi?.endAt)?.toISOString() ?? null,
        students: rows.map((r) => ({
          id: r.id, name: r.name, status: r.cells[0].status, late: r.cells[0].late, help: r.cells[0].help,
          attempts: r.attempts[a.id] ?? 0, passedAt: r.passedAt[a.id], note: participationNote(r.cells[0]),
          comments: notes.filter((n) => n.studentId.toHexString() === r.id).length,
        })),
      };
    }),
  );
  return Response.json({ id: a.id, title: a.doc.title, classes: out }, { headers: { "cache-control": "no-store" } });
}
