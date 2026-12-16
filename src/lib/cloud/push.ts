import { createHash } from "node:crypto";
import { after } from "next/server";
import type { ObjectId } from "mongodb";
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

export async function sendPush(userIds: ObjectId[], kind: PushKind, message: PushMessage): Promise<void> {
  if (!userIds.length) return;
  const { users, pushSubs } = collections();
  const subs = await pushSubs.find({ userId: { $in: userIds } }).toArray();
  if (!subs.length) return;
  const off = await users.find({ _id: { $in: subs.map((s) => s.userId) }, [`notif.${kind}`]: false }, { projection: { _id: 1 } }).toArray();
  const keys = await vapidKeys();
  const text = JSON.stringify({ ...message, title: message.title.slice(0, 120), body: message.body.slice(0, 240) });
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
