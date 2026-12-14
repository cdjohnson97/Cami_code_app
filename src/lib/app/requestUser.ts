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
