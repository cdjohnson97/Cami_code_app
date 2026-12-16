import { ObjectId } from "mongodb";
import { collections } from "@/lib/cloud/mongo";
import { CLASS_ERRORS, chatRoom, classViewer } from "@/lib/cloud/classAccess";
import { cleanMessage, TYPING_MS } from "@/lib/classNews";
import { notify } from "@/lib/cloud/push";
import { studentIds } from "@/lib/cloud/suivi";
import { rateLimit } from "@/lib/rateLimit";

// Discussion de classe (2026-12-15) : élèves membres, prof propriétaire et admin.
// Avec ?eleve=<id>, les mêmes échanges en privé entre cet·te élève et le ou la prof (voir `chatRoom`).
// GET  ?since=<ms> : messages (200 derniers, ou ceux d'après `since`) ; marque la discussion comme lue.
// POST { text, replyTo? } : écrire, ou répondre à un message précis.
// POST { typing: true } : « est en train d'écrire », visible quelques secondes par les autres.
// DELETE ?message=<id> : l'auteur·rice, ou le ou la prof (modération).

const error = (status: number, message: string) => Response.json({ error: message }, { status });
type Ctx = { params: Promise<{ id: string }> };

async function enter(request: Request, context: Ctx) {
  const v = await classViewer((await context.params).id);
  if (typeof v === "number") return error(v, CLASS_ERRORS[v]);
  const room = chatRoom(v, new URL(request.url).searchParams.get("eleve"));
  return typeof room === "number" ? error(room, CLASS_ERRORS[room]) : { v, room };
}

/** L'autre personne d'une discussion privée, et sa dernière lecture de cette discussion (« Vu »). */
async function peerOf(id: ObjectId, room: string) {
  const { users, preferences } = collections();
  const [u, p] = await Promise.all([users.findOne({ _id: id }, { projection: { name: 1, [`seen.${room}`]: 1 } }), preferences.findOne({ _id: id }, { projection: { name: 1 } })]);
  return { id: id.toHexString(), name: (p?.name as string | undefined) || u?.name || "Prof", seenAt: u?.seen?.[room]?.getTime() ?? 0 };
}

export async function GET(request: Request, context: Ctx) {
  const e = await enter(request, context);
  if (e instanceof Response) return e;
  const { v, room } = e;
  const since = Number(new URL(request.url).searchParams.get("since"));
  const { classMessages, users, typing } = collections();
  const filter = { classId: v.cls._id, studentId: room.studentId, ...(since > 0 ? { createdAt: { $gt: new Date(since) } } : {}) };
  const docs = (await classMessages.find(filter).sort({ createdAt: -1 }).limit(200).toArray()).reverse();
  // Les messages cités qui ne sont pas dans la page (plus anciens).
  const byId = new Map(docs.map((d) => [d._id.toHexString(), d]));
  const missing = docs.map((d) => d.replyTo).filter((r): r is ObjectId => !!r && !byId.has(r.toHexString()));
  if (missing.length) for (const d of await classMessages.find({ _id: { $in: missing }, classId: v.cls._id, studentId: room.studentId }).toArray()) byId.set(d._id.toHexString(), d);
  const other = room.studentId && (room.studentId.equals(v.me) ? v.cls.teacherId : room.studentId);
  const [writing, peer] = await Promise.all([
    typing.find({ room: room.key, userId: { $ne: v.me }, at: { $gt: new Date(Date.now() - TYPING_MS) } }).limit(12).toArray(),
    other ? peerOf(other, room.key) : null,
    users.updateOne({ _id: v.me }, { $set: { [`seen.${room.key}`]: new Date() } }),
  ]);
  return Response.json(
    {
      me: v.me.toHexString(),
      // En privé, chacun·e ne supprime que ses propres messages.
      staff: v.staff && !room.studentId,
      peer,
      typing: writing.map((t) => ({ id: t.userId.toHexString(), name: t.name })),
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
  const e = await enter(request, context);
  if (e instanceof Response) return e;
  const { v, room } = e;
  const typingId = `${room.key}|${v.me.toHexString()}`;
  const body = (await request.json().catch(() => null)) as { text?: unknown; replyTo?: unknown; typing?: unknown } | null;
  if (body?.typing === true) {
    if (rateLimit(`typing:${v.me.toHexString()}`, 40, 60_000))
      await collections().typing.updateOne({ _id: typingId }, { $set: { room: room.key, userId: v.me, name: v.name, at: new Date() } }, { upsert: true });
    return Response.json({ ok: true });
  }
  if (!rateLimit(`chat:${v.me.toHexString()}`, 20, 60_000)) return error(429, "Doucement : attends un peu avant d’écrire encore.");
  const text = cleanMessage(body?.text);
  if (!text) return error(400, "Écris un message (1000 caractères au plus).");
  let replyTo: ObjectId | null = null;
  if (body?.replyTo != null) {
    if (typeof body.replyTo !== "string" || !ObjectId.isValid(body.replyTo)) return error(400, "Message cité invalide");
    replyTo = new ObjectId(body.replyTo);
    if (!(await collections().classMessages.findOne({ _id: replyTo, classId: v.cls._id, studentId: room.studentId }, { projection: { _id: 1 } }))) return error(400, "Message cité introuvable");
  }
  const doc = { _id: new ObjectId(), classId: v.cls._id, studentId: room.studentId, authorId: v.me, authorName: v.name, role: v.role === "student" ? ("student" as const) : v.role, text, replyTo, createdAt: new Date() };
  await Promise.all([collections().classMessages.insertOne(doc), collections().typing.deleteOne({ _id: typingId })]);
  const cid = v.cls._id.toHexString();
  if (room.studentId) {
    const toTeacher = room.studentId.equals(v.me);
    notify([toTeacher ? v.cls.teacherId : room.studentId], "prive", { title: `${v.name} t’a écrit`, body: text, url: toTeacher ? `/enseignant/discussions?classe=${cid}&eleve=${v.me.toHexString()}` : "/eleve/prof", tag: room.key });
  } else {
    const students = studentIds(v.cls).filter((x) => !x.equals(v.me));
    notify(students, "messages", { title: `${v.name} · ${v.cls.name}`, body: text, url: "/eleve/discussion", tag: room.key });
    if (!v.cls.teacherId.equals(v.me)) notify([v.cls.teacherId], "messages", { title: `${v.name} · ${v.cls.name}`, body: text, url: `/enseignant/discussions?classe=${cid}`, tag: room.key });
  }
  return Response.json({ ok: true, id: doc._id.toHexString() });
}

export async function DELETE(request: Request, context: Ctx) {
  const e = await enter(request, context);
  if (e instanceof Response) return e;
  const { v, room } = e;
  const id = new URL(request.url).searchParams.get("message");
  if (!id || !ObjectId.isValid(id)) return error(400, "Message invalide");
  const { classMessages } = collections();
  const msg = await classMessages.findOne({ _id: new ObjectId(id), classId: v.cls._id, studentId: room.studentId });
  if (!msg) return error(404, "Message introuvable");
  if ((!v.staff || room.studentId) && !msg.authorId.equals(v.me)) return error(403, "Tu ne peux supprimer que tes propres messages.");
  await classMessages.deleteOne({ _id: msg._id });
  return Response.json({ ok: true });
}
