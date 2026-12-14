import { cloudEnabled } from "@/lib/cloud/config";
import { redeemAppCode } from "@/lib/app/codes";
import { createAppToken } from "@/lib/app/token";
import { clientIp, rateLimit } from "@/lib/rateLimit";

// POST { code } → { token, expiresAt } : l'extension VS Code échange le code reçu après la connexion
// (voir /app-connexion) contre un jeton d'appareil de 90 jours.

export async function POST(request: Request) {
  if (!cloudEnabled) return Response.json({ error: "Comptes désactivés" }, { status: 404 });
  if (!rateLimit(`app-token:${clientIp(request)}`, 20, 15 * 60_000)) {
    return Response.json({ error: "Trop d'essais, réessaie dans quelques minutes" }, { status: 429 });
  }
  let code: unknown;
  try {
    code = (await request.json())?.code;
  } catch {
    return Response.json({ error: "JSON invalide" }, { status: 400 });
  }
  if (typeof code !== "string" || code.length > 100) return Response.json({ error: "Code invalide" }, { status: 400 });

  const userId = await redeemAppCode(code);
  if (!userId) return Response.json({ error: "Code périmé ou déjà utilisé" }, { status: 401 });
  const { token, expiresAt } = await createAppToken(userId.toHexString(), process.env.AUTH_SECRET ?? "");
  return Response.json({ token, expiresAt });
}
