import { ObjectId } from "mongodb";
import { currentUserId } from "@/lib/app/requestUser";
import { collections } from "@/lib/cloud/mongo";
import { checkDeadlines } from "@/lib/cloud/deadlines";

// Les notifications du logiciel PC, qui n'a pas de Web Push : il demande ce qui est arrivé depuis la dernière fois (une
// fois par minute, même fenêtre fermée). `sendPush` (lib/cloud/push.ts) les range pour qui a donné signe de vie ici.
// GET ?depuis=<ms> → { notifs, depuis }. Sans `depuis` (première fois) : rien, juste le point de départ.

const KEEP_MS = 2 * 86_400_000;

export async function GET(request: Request) {
  const id = await currentUserId();
  if (!id) return Response.json({ error: "Non connecté" }, { status: 401 });
  const me = new ObjectId(id);
  const { users, appNotifs } = collections();
  const now = new Date();
  checkDeadlines();
  await Promise.all([
    users.updateOne({ _id: me }, { $set: { appSeenAt: now } }),
    appNotifs.deleteMany({ userId: me, createdAt: { $lt: new Date(now.getTime() - KEEP_MS) } }),
  ]);
  const since = Number(new URL(request.url).searchParams.get("depuis"));
  const headers = { "cache-control": "no-store" };
  if (!(since > 0)) return Response.json({ notifs: [], depuis: now.getTime() }, { headers });
  const docs = await appNotifs.find({ userId: me, createdAt: { $gt: new Date(since) } }).sort({ createdAt: 1 }).limit(50).toArray();
  return Response.json(
    // Le point de départ suivant est la dernière reçue, pas l'heure : une notification rangée pendant cette lecture ne se perd pas.
    { notifs: docs.map(({ title, body, url, tag }) => ({ title, body, url, tag })), depuis: docs.at(-1)?.createdAt.getTime() ?? since },
    { headers },
  );
}
