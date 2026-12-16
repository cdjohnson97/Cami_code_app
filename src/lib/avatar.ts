// Photo de profil : recadrée et réduite dans le navigateur (AVATAR_SIZE), puis vérifiée ici par le serveur, qui
// regarde les premiers octets du fichier (jamais le type annoncé). Pur et testé.

export const AVATAR_SIZE = 256;
export const AVATAR_MAX_BYTES = 80_000;

/** Le type d'une image d'après ses premiers octets, ou null. Pas de SVG : il peut contenir du code. */
export function imageMime(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  const at = (i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

/** `data:image/…;base64,…` → octets et type vérifiés, ou null. */
export function parseAvatar(v: unknown): { mime: string; bytes: Uint8Array } | null {
  if (typeof v !== "string" || v.length > AVATAR_MAX_BYTES * 1.4 + 64) return null;
  const m = /^data:image\/[a-z]+;base64,([A-Za-z0-9+/]+={0,2})$/.exec(v);
  if (!m) return null;
  const bytes = Uint8Array.from(atob(m[1].length % 4 ? "" : m[1]), (c) => c.charCodeAt(0));
  const mime = imageMime(bytes);
  return mime && bytes.length <= AVATAR_MAX_BYTES ? { mime, bytes } : null;
}
