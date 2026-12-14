import { decode, encode } from "next-auth/jwt";

// Jeton d'appareil : il permet à l'extension VS Code (et plus tard aux applis PC / Android) de parler à
// l'API au nom d'un compte, sans cookie. Chiffré avec AUTH_SECRET comme la session du site, mais avec un
// autre « sel » : un cookie de session ne peut pas servir de jeton d'appareil, et inversement.

const SALT = "kyacode-app-token";
export const APP_TOKEN_DAYS = 90;
const MAX_AGE = APP_TOKEN_DAYS * 24 * 3600;

export async function createAppToken(userId: string, secret: string): Promise<{ token: string; expiresAt: number }> {
  const token = await encode({ token: { sub: userId, kind: "app" }, secret, salt: SALT, maxAge: MAX_AGE });
  return { token, expiresAt: Date.now() + MAX_AGE * 1000 };
}

/** L'id de l'utilisateur, ou null si le jeton est absent, faux, d'une autre sorte ou périmé. */
export async function verifyAppToken(token: string, secret: string): Promise<string | null> {
  if (!token) return null;
  try {
    const payload = await decode({ token, secret, salt: SALT });
    return payload?.kind === "app" && typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  return match ? match[1] : null;
}

// Où renvoyer après la connexion : seulement VS Code (notre extension) ou les applis KyaCode. Jamais un
// site web : le code à usage unique y partirait.
const RETURNS = [/^vscode(-insiders)?:\/\/kyacode\.kyacode\/auth$/, /^kyacode:\/\/auth$/];

export function safeAppReturn(raw: string | null | undefined): string | null {
  return raw && RETURNS.some((re) => re.test(raw)) ? raw : null;
}
