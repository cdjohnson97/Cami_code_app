import { Binary } from "mongodb";
import { userIdFromRequest } from "@/lib/app/requestUser";
import { AVATAR_MAX_BYTES, parseAvatar } from "@/lib/avatar";
import { collections } from "@/lib/cloud/mongo";
import { rateLimit } from "@/lib/rateLimit";

// PUT { image: "data:image/…;base64,…" } : ma photo de profil. DELETE : la retirer.

const error = (status: number, message: string) => Response.json({ error: message }, { status });

export async function PUT(request: Request) {
  const me = await userIdFromRequest(request);
  if (!me) return error(401, "Non connecté");
  if (!rateLimit(`photo:${me.toHexString()}`, 20, 60 * 60_000)) return error(429, "Trop de changements de photo : réessaie plus tard.");
  const raw = await request.text();
  if (raw.length > AVATAR_MAX_BYTES * 1.5) return error(413, "Photo trop lourde.");
  let body: { image?: unknown } | null = null;
  try {
    body = JSON.parse(raw);
  } catch {
    // corps invalide
  }
  const image = parseAvatar(body?.image);
  if (!image) return error(400, "Cette image n’est pas acceptée : choisis une photo JPEG, PNG ou WebP.");
  await collections().avatars.updateOne({ _id: me }, { $set: { mime: image.mime, data: new Binary(image.bytes), updatedAt: new Date() } }, { upsert: true });
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const me = await userIdFromRequest(request);
  if (!me) return error(401, "Non connecté");
  await collections().avatars.deleteOne({ _id: me });
  return Response.json({ ok: true });
}
