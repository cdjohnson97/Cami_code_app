import { ObjectId } from "mongodb";
import { collections } from "@/lib/cloud/mongo";
import { CLASS_ERRORS, classViewer } from "@/lib/cloud/classAccess";
import { chatKey, cleanMessage } from "@/lib/classNews";
import { rateLimit } from "@/lib/rateLimit";

// Discussion de classe (2026-12-15) : élèves membres, prof propriétaire et admin.
// GET  ?since=<ms> : messages (200 derniers, ou ceux d'après `since`) ; marque la discussion comme lue.
// POST { text, replyTo? } : écrire, ou répondre à un message précis.
// DELETE ?message=<id> : l'auteur·rice, ou le ou la prof (modération).

const error = (status: number, message: string) => Response.json({ error: message }, { status });
type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Ctx) {
  const v = await classViewer((await context.params).id);
  if (typeof v === "number") return error(v, CLASS_ERRORS[v]);
  const since = Number(new URL(request.url).searchParams.get("since"));
  const { classMessages, users } = collections();
  const filter = { classId: v.cls._id, ...(since > 0 ? { createdAt: { $gt: new Date(since) } } : {}) };
  const docs = (await classMessages.find(filter).sort({ createdAt: -1 }).limit(200).toArray()).reverse();
  // Les messages cités qui ne sont pas dans la page (plus anciens).
  const byId = new Map(docs.map((d) => [d._id.toHexString(), d]));
  const missing = docs.map((d) => d.replyTo).filter((r): r is ObjectId => !!r && !byId.has(r.toHexString()));
  if (missing.length) for (const d of await classMessages.find({ _id: { $in: missing } }).toArray()) byId.set(d._id.toHexString(), d);
  await users.updateOne({ _id: v.me }, { $set: { [`seen.${chatKey(v.cls._id.toHexString())}`]: new Date() } });
  return Response.json(
    {
      me: v.me.toHexString(),
      staff: v.staff,
      messages: docs.map((d) => {
        const r = d.replyTo ? byId.get(d.replyTo.toHexString()) : null;
        return {
          id: d._id.toHexString(),
          authorId: d.authorId.toHexString(),
          authorName: d.authorName,
          role: d.role,
          text: d.text,
          createdAt: d.createdAt.getTime(),
          replyTo: r ? { id: r._id.toHexString(), authorName: r.authorName, text: r.text.slice(0, 140) } : d.replyTo ? { id: d.replyTo.toHexString(), authorName: "", text: "Message supprimé" } : null,
        };
      }),
    },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: Request, context: Ctx) {
  const v = await classViewer((await context.params).id);
  if (typeof v === "number") return error(v, CLASS_ERRORS[v]);
  if (!rateLimit(`chat:${v.me.toHexString()}`, 20, 60_000)) return error(429, "Doucement : attends un peu avant d’écrire encore.");
  const body = (await request.json().catch(() => null)) as { text?: unknown; replyTo?: unknown } | null;
  const text = cleanMessage(body?.text);
  if (!text) return error(400, "Écris un message (1000 caractères au plus).");
  let replyTo: ObjectId | null = null;
  if (body?.replyTo != null) {
    if (typeof body.replyTo !== "string" || !ObjectId.isValid(body.replyTo)) return error(400, "Message cité invalide");
    replyTo = new ObjectId(body.replyTo);
    if (!(await collections().classMessages.findOne({ _id: replyTo, classId: v.cls._id }, { projection: { _id: 1 } }))) return error(400, "Message cité introuvable");
  }
  const doc = { _id: new ObjectId(), classId: v.cls._id, authorId: v.me, authorName: v.name, role: v.role === "student" ? ("student" as const) : v.role, text, replyTo, createdAt: new Date() };
  await collections().classMessages.insertOne(doc);
  return Response.json({ ok: true, id: doc._id.toHexString() });
}

export async function DELETE(request: Request, context: Ctx) {
  const v = await classViewer((await context.params).id);
  if (typeof v === "number") return error(v, CLASS_ERRORS[v]);
  const id = new URL(request.url).searchParams.get("message");
  if (!id || !ObjectId.isValid(id)) return error(400, "Message invalide");
  const { classMessages } = collections();
  const msg = await classMessages.findOne({ _id: new ObjectId(id), classId: v.cls._id });
  if (!msg) return error(404, "Message introuvable");
  if (!v.staff && !msg.authorId.equals(v.me)) return error(403, "Tu ne peux supprimer que tes propres messages.");
  await classMessages.deleteOne({ _id: msg._id });
  return Response.json({ ok: true });
}
