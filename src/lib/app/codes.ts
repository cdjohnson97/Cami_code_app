import { randomBytes } from "node:crypto";
import type { ObjectId } from "mongodb";
import { collections } from "@/lib/cloud/mongo";

const CODE_TTL_MS = 2 * 60_000;

/** Un code à usage unique pour `userId`, valable 2 minutes (les codes périmés sont effacés au passage). */
export async function issueAppCode(userId: ObjectId): Promise<string> {
  const { appCodes } = collections();
  const code = randomBytes(24).toString("base64url");
  await appCodes.deleteMany({ expiresAt: { $lt: new Date() } });
  await appCodes.insertOne({ _id: code, userId, expiresAt: new Date(Date.now() + CODE_TTL_MS) });
  return code;
}

/** Échange le code contre l'id de son utilisateur, une seule fois. */
export async function redeemAppCode(code: string): Promise<ObjectId | null> {
  const doc = await collections().appCodes.findOneAndDelete({ _id: code, expiresAt: { $gt: new Date() } });
  return doc?.userId ?? null;
}
