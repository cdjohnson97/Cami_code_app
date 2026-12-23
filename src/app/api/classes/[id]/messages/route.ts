import { ObjectId } from "mongodb";
import { currentUserId } from "@/lib/app/requestUser";
import { DELETED, type ChatMsg } from "@/lib/chatLive";
import { cleanMessage } from "@/lib/classNews";
import { enterRoom, roomKeyOf } from "@/lib/cloud/classAccess";
import { collections, type ClassMessageDoc } from "@/lib/cloud/mongo";
import { notify } from "@/lib/cloud/push";
import { studentIds } from "@/lib/cloud/suivi";
import { rateLimit } from "@/lib/rateLimit";
import { publish } from "@/lib/cloud/relay";
import { listening } from "@/lib/realtime";

// Discussion de classe (2026-12-15) : élèves membres, prof propriétaire et admin.
// Avec ?eleve=<id>, les mêmes échanges en privé entre cet·te élève et le ou la prof (voir `chatRoom`).
// Les nouveautés arrivent en direct par `flux/` ; ici on lit l'historique et on écrit.
// GET  : les 200 derniers messages ; marque la discussion comme lue.
// POST { text, replyTo? } : écrire, ou répondre à un message précis.
// POST { typing: true } : « est en train d'écrire », visible quelques secondes par les autres. Gardé une minute au plus en base (relais entre serveurs).
// POST { seen: true } : un message vient d'arriver sous mes yeux.
// DELETE ?message=<id> : l'auteur·rice, ou le ou la prof (modération).

const error = (status: number, message: string) => Response.json({ error: message }, { status });
type Ctx = { params: Promise<{ id: string }> };

const enter = async (request: Request, context: Ctx) => enterRoom(request, (await context.params).id);

function toMsg(d: ClassMessageDoc, quoted: { _id: ObjectId; authorName: string; text: string } | null | undefined): ChatMsg {
  return {
    id: d._id.toHexString(),
    authorId: d.authorId.toHexString(),
    authorName: d.authorName,
    role: d.role,
    text: d.text,
    createdAt: d.createdAt.getTime(),
    replyTo: quoted ? { id: quoted._id.toHexString(), authorName: quoted.authorName, text: quoted.text.slice(0, 140) } : d.replyTo ? { id: d.replyTo.toHexString(), authorName: "", text: DELETED } : null,
  };
}

/** La discussion est lue jusqu'à maintenant. En privé, l'autre voit « Vu » aussitôt. */
async function markSeen(me: ObjectId, key: string, isPrivate: boolean) {
  const at = new Date();
  await collections().users.updateOne({ _id: me }, { $set: { [`seen.${key}`]: at } });
  if (isPrivate) publish(key, { type: "vu", id: me.toHexString(), at: at.getTime() }, me.toHexString());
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
  const { classMessages } = collections();
  const docs = (await classMessages.find({ classId: v.cls._id, studentId: room.studentId }).sort({ createdAt: -1 }).limit(200).toArray()).reverse();
  // Les messages cités qui ne sont pas dans la page (plus anciens).
  const byId = new Map(docs.map((d) => [d._id.toHexString(), d]));
  const missing = docs.map((d) => d.replyTo).filter((r): r is ObjectId => !!r && !byId.has(r.toHexString()));
  if (missing.length) for (const d of await classMessages.find({ _id: { $in: missing }, classId: v.cls._id, studentId: room.studentId }).toArray()) byId.set(d._id.toHexString(), d);
  const other = room.studentId && (room.studentId.equals(v.me) ? v.cls.teacherId : room.studentId);
  const [peer] = await Promise.all([other ? peerOf(other, room.key) : null, markSeen(v.me, room.key, !!room.studentId)]);
  return Response.json(
    {
      me: v.me.toHexString(),
      // En privé, chacun·e ne supprime que ses propres messages.
      staff: v.staff && !room.studentId,
      peer,
      messages: docs.map((d) => toMsg(d, d.replyTo && byId.get(d.replyTo.toHexString()))),
    },
    { headers: { "cache-control": "no-store" } },
  );
}

/** « écrit » et « lu » : fréquents, donc sans relire l'accès quand la discussion est déjà ouverte en direct. */
async function signal(request: Request, context: Ctx, kind: "typing" | "seen") {
  const eleve = new URL(request.url).searchParams.get("eleve");
  const key = roomKeyOf((await context.params).id, eleve);
  const uid = await currentUserId();
  let open: { userId: string; name: string } | undefined = uid ? listening(key, uid) : undefined;
  if (!open) {
    const e = await enter(request, context);
    if (e instanceof Response) return e;
    open = { userId: e.v.me.toHexString(), name: e.v.name };
  }
  if (rateLimit(`${kind}:${open.userId}`, 60, 60_000)) {
    if (kind === "typing") publish(key, { type: "ecrit", id: open.userId, name: open.name }, open.userId);
    else await markSeen(new ObjectId(open.userId), key, eleve !== null);
  }
  return Response.json({ ok: true });
}

export async function POST(request: Request, context: Ctx) {
  const body = (await request.json().catch(() => null)) as { text?: unknown; replyTo?: unknown; typing?: unknown; seen?: unknown } | null;
  if (body?.typing === true) return signal(request, context, "typing");
  if (body?.seen === true) return signal(request, context, "seen");
  const e = await enter(request, context);
  if (e instanceof Response) return e;
  const { v, room } = e;
  if (!rateLimit(`chat:${v.me.toHexString()}`, 20, 60_000)) return error(429, "Doucement : attends un peu avant d’écrire encore.");
  const text = cleanMessage(body?.text);
  if (!text) return error(400, "Écris un message (1000 caractères au plus).");
  let replyTo: ObjectId | null = null;
  let quoted: ClassMessageDoc | null = null;
  if (body?.replyTo != null) {
    if (typeof body.replyTo !== "string" || !ObjectId.isValid(body.replyTo)) return error(400, "Message cité invalide");
    replyTo = new ObjectId(body.replyTo);
    quoted = await collections().classMessages.findOne({ _id: replyTo, classId: v.cls._id, studentId: room.studentId });
    if (!quoted) return error(400, "Message cité introuvable");
  }
  const doc = { _id: new ObjectId(), classId: v.cls._id, studentId: room.studentId, authorId: v.me, authorName: v.name, role: v.role === "student" ? ("student" as const) : v.role, text, replyTo, createdAt: new Date() };
  await collections().classMessages.insertOne(doc);
  const message = toMsg(doc, quoted);
  publish(room.key, { type: "message", message });
  const cid = v.cls._id.toHexString();
  if (room.studentId) {
    const toTeacher = room.studentId.equals(v.me);
    notify([toTeacher ? v.cls.teacherId : room.studentId], "prive", { title: `${v.name} t’a écrit`, body: text, url: toTeacher ? `/enseignant/discussions?classe=${cid}&eleve=${v.me.toHexString()}` : "/eleve/prof", tag: room.key });
  } else {
    const students = studentIds(v.cls).filter((x) => !x.equals(v.me));
    notify(students, "messages", { title: `${v.name} · ${v.cls.name}`, body: text, url: "/eleve/discussion", tag: room.key });
    if (!v.cls.teacherId.equals(v.me)) notify([v.cls.teacherId], "messages", { title: `${v.name} · ${v.cls.name}`, body: text, url: `/enseignant/discussions?classe=${cid}`, tag: room.key });
  }
  return Response.json({ ok: true, id: message.id, message });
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
  publish(room.key, { type: "supprime", id });
  return Response.json({ ok: true });
}
