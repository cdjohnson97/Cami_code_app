import { createHash } from "node:crypto";
import { after } from "next/server";
import { ObjectId } from "mongodb";
import { collections } from "./mongo";
import { createVapidKeys, encryptPush, vapidHeader } from "@/lib/push/crypto";
import type { PushKind, PushMessage } from "@/lib/push/kinds";

// Envoi des notifications sur les téléphones et ordinateurs (Web Push). Les clés du serveur sont créées au premier
// besoin et gardées dans MongoDB : aucune variable d'environnement à ajouter.

const SUBJECT = process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ? process.env.NEXT_PUBLIC_APP_URL : "https://cami-ze8d.onrender.com";
export const pushId = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex");

export async function vapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const { serverSettings } = collections();
  const found = await serverSettings.findOne({ _id: "vapid" });
  if (found) return found;
  // Deux instances au même moment : la première paire écrite gagne.
  await serverSettings.updateOne({ _id: "vapid" }, { $setOnInsert: createVapidKeys() }, { upsert: true }).catch(() => {});
  const keys = await serverSettings.findOne({ _id: "vapid" });
  if (!keys) throw new Error("Clés de notification introuvables");
  return keys;
}

/** Logiciel PC ouvert dans le mois : ses notifications l'attendent dans `app_notifs`. */
const APP_MS = 30 * 86_400_000;

export async function sendPush(userIds: ObjectId[], kind: PushKind | "coder", message: PushMessage): Promise<void> {
  if (!userIds.length) return;
  const { users, pushSubs, appNotifs } = collections();
  const note = { ...message, title: message.title.slice(0, 120), body: message.body.slice(0, 240) };
  const [subs, apps] = await Promise.all([
    pushSubs.find({ userId: { $in: userIds } }).toArray(),
    // « coder » : le logiciel PC programme lui-même ses rappels.
    kind === "coder" ? [] : users.find({ _id: { $in: userIds }, appSeenAt: { $gt: new Date(Date.now() - APP_MS) }, [`notif.${kind}`]: { $ne: false } }, { projection: { _id: 1 } }).toArray(),
  ]);
  if (apps.length) await appNotifs.insertMany(apps.map((u) => ({ _id: new ObjectId(), userId: u._id, title: note.title, body: note.body, url: note.url, tag: note.tag, createdAt: new Date() })));
  if (!subs.length) return;
  const off = await users.find({ _id: { $in: subs.map((s) => s.userId) }, [`notif.${kind}`]: false }, { projection: { _id: 1 } }).toArray();
  const keys = await vapidKeys();
  const text = JSON.stringify(note);
  await Promise.allSettled(
    subs
      .filter((s) => !off.some((u) => u._id.equals(s.userId)))
      .map(async (s) => {
        const r = await fetch(s.endpoint, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(8_000),
          headers: { Authorization: vapidHeader(s.endpoint, keys, SUBJECT), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high" },
          body: new Uint8Array(encryptPush(text, s)),
        });
        // L'appareil ne veut plus de notifications (permission retirée, appli effacée).
        if (r.status === 404 || r.status === 410) await pushSubs.deleteOne({ _id: s._id });
      }),
  );
}

/** Fait un travail après la réponse, sans jamais la ralentir ni la faire échouer. */
export function later(job: () => Promise<unknown>) {
  const safe = () => job().catch((e) => console.error("KyaCode, notification :", e instanceof Error ? e.message : e));
  try {
    after(safe);
  } catch {
    void safe(); // hors d'une requête (tests)
  }
}

export const notify = (userIds: ObjectId[], kind: PushKind, message: PushMessage) => later(() => sendPush(userIds, kind, message));
