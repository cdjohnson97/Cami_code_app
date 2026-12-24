import { NextResponse } from "next/server";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";
import { isValidEmail, normalizeEmail } from "@/lib/credentials";
import { clientIp, rateLimit } from "@/lib/rateLimit";

/**
 * Vérifie si un email est déjà associé à un compte (pour proposer « Se connecter » au lieu de
 * « Créer un compte »). Sans connexion requise, donc limité par IP : sinon n'importe qui
 * pourrait vérifier en masse quelles adresses ont un compte KyaCode.
 */
export async function POST(request: Request) {
  if (!cloudEnabled) return NextResponse.json({ error: "Backend non configuré" }, { status: 404 });
  if (!rateLimit(`check-email:${clientIp(request)}`, 200, 15 * 60_000)) {
    return NextResponse.json({ error: "Trop de requêtes" }, { status: 429 });
  }
  try {
    const body = await request.json().catch(() => null);
    const normalized = normalizeEmail(body?.email);
    if (!isValidEmail(normalized)) {
      return NextResponse.json({ error: "Email invalide" }, { status: 400 });
    }

    const { users } = collections();
    const existing = await users.findOne({ email: normalized }, { projection: { _id: 1 } });

    return NextResponse.json({ exists: !!existing });
  } catch {
    return NextResponse.json({ error: "Impossible de vérifier l'email" }, { status: 500 });
  }
}
