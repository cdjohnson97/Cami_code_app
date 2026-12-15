import { ObjectId } from "mongodb";
import { auth } from "@/auth";
import { cloudEnabled } from "@/lib/cloud/config";
import { bearerToken, verifyAppToken } from "./token";

/**
 * L'utilisateur d'une requête d'API : la session du site (cookie) ou un jeton d'appareil
 * (`Authorization: Bearer …`, extension VS Code). L'id vient toujours de là, jamais du corps de la requête.
 */
export async function userIdFromRequest(request: Request): Promise<ObjectId | null> {
  if (!cloudEnabled) return null;
  const bearer = bearerToken(request);
  const id = bearer
    ? await verifyAppToken(bearer, process.env.AUTH_SECRET ?? "")
    : (await auth())?.user?.id;
  return id && ObjectId.isValid(id) ? new ObjectId(id) : null;
}

/**
 * Comme `userIdFromRequest`, sans avoir la requête sous la main (lit ses en-têtes via `next/headers`) : l'id de
 * la session du site ou du jeton d'appareil (logiciel PC, Android, VS Code), en texte. Pour les routes du parcours.
 */
export async function currentUserId(): Promise<string | null> {
  if (!cloudEnabled) return null;
  const { headers } = await import("next/headers");
  const h = await headers();
  const match = /^Bearer\s+(\S+)$/i.exec(h.get("authorization") ?? "");
  const id = match ? await verifyAppToken(match[1], process.env.AUTH_SECRET ?? "") : (await auth())?.user?.id;
  return id && ObjectId.isValid(id) ? id : null;
}
