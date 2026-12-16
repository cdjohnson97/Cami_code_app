import { CLASS_ERRORS, classViewer } from "@/lib/cloud/classAccess";
import { collections } from "@/lib/cloud/mongo";
import { privateThreads } from "@/lib/cloud/privateThreads";

// GET /api/classes/[id]/prive : les élèves de la classe avec leur dernier message privé, pour le ou la prof de la classe.

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const v = await classViewer((await context.params).id);
  if (typeof v === "number") return Response.json({ error: CLASS_ERRORS[v] }, { status: v });
  if (!v.cls.teacherId.equals(v.me)) return Response.json({ error: "Réservé au ou à la prof de la classe" }, { status: 403 });
  const seen = (await collections().users.findOne({ _id: v.me }, { projection: { seen: 1 } }))?.seen ?? {};
  return Response.json({ students: await privateThreads(v.cls, v.me, seen, true) }, { headers: { "cache-control": "no-store" } });
}
