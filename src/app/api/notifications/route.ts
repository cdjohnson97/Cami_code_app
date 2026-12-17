import { userIdFromRequest } from "@/lib/app/requestUser";
import { collections } from "@/lib/cloud/mongo";
import { pushId, sendPush, vapidKeys } from "@/lib/cloud/push";
import { cleanPushPrefs, cleanSubscription, cleanTz, STUDENT_KINDS, TEACHER_KINDS } from "@/lib/push/kinds";
import { rateLimit } from "@/lib/rateLimit";

// Notifications sur l'appareil. GET : clé publique, sortes proposées et choix. POST { subscription } : cet appareil les
// reçoit. PUT { prefs } : couper ou remettre une sorte. DELETE { endpoint } : cet appareil n'en reçoit plus.

const error = (status: number, message: string) => Response.json({ error: message }, { status });

export async function GET(request: Request) {
  const me = await userIdFromRequest(request);
  if (!me) return error(401, "Non connecté");
  const [user, keys] = await Promise.all([collections().users.findOne({ _id: me }, { projection: { role: 1, notif: 1 } }), vapidKeys()]);
  const kinds = user?.role === "teacher" || user?.role === "admin" ? TEACHER_KINDS : STUDENT_KINDS;
  return Response.json({ publicKey: keys.publicKey, kinds, prefs: user?.notif ?? {} }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  const me = await userIdFromRequest(request);
  if (!me) return error(401, "Non connecté");
  if (!rateLimit(`push:${me.toHexString()}`, 20, 60 * 60_000)) return error(429, "Trop d’essais : réessaie plus tard.");
  const body = (await request.json().catch(() => null)) as { subscription?: unknown; tz?: unknown } | null;
  const sub = cleanSubscription(body?.subscription);
  const tz = cleanTz(body?.tz);
  if (!sub) return error(400, "Ce navigateur n’est pas pris en charge.");
  // Un appareil = un compte : sur un ordinateur partagé, le dernier compte connecté prend la place.
  await collections().pushSubs.updateOne({ _id: pushId(sub.endpoint) }, { $set: { ...sub, userId: me, createdAt: new Date(), ...(tz ? { tz } : {}) } }, { upsert: true });
  await sendPush([me], "prive", { title: "Notifications activées", body: "Tu seras prévenu·e ici des nouveautés de ta classe.", url: "/", tag: "bienvenue" }).catch(() => {});
  return Response.json({ ok: true });
}

export async function PUT(request: Request) {
  const me = await userIdFromRequest(request);
  if (!me) return error(401, "Non connecté");
  const prefs = cleanPushPrefs(((await request.json().catch(() => null)) as { prefs?: unknown } | null)?.prefs);
  if (!prefs) return error(400, "Choix invalide");
  await collections().users.updateOne({ _id: me }, { $set: Object.fromEntries(Object.entries(prefs).map(([k, v]) => [`notif.${k}`, v])) });
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const me = await userIdFromRequest(request);
  if (!me) return error(401, "Non connecté");
  const { endpoint } = ((await request.json().catch(() => null)) ?? {}) as { endpoint?: unknown };
  if (typeof endpoint !== "string") return error(400, "Appareil invalide");
  await collections().pushSubs.deleteOne({ _id: pushId(endpoint), userId: me });
  return Response.json({ ok: true });
}
