import { redirect } from "next/navigation";
import { ObjectId } from "mongodb";
import { auth } from "@/auth";
import { cloudEnabled } from "@/lib/cloud/config";
import { collections } from "@/lib/cloud/mongo";

// Aiguillage après la connexion (2026-12-14) : chacun·e arrive chez soi. Enseignant·e → son tableau
// de bord, admin → le suivi admin, élève (ou rôle illisible) → le parcours. Le rôle est relu en base.
export const dynamic = "force-dynamic";

export default async function Accueil() {
  let target = "/";
  const id = cloudEnabled ? (await auth())?.user?.id : null;
  if (id && ObjectId.isValid(id)) {
    try {
      const me = await collections().users.findOne({ _id: new ObjectId(id) }, { projection: { role: 1 } });
      if (me?.role === "teacher") target = "/enseignant";
      else if (me?.role === "admin") target = "/admin";
    } catch {
      // MongoDB injoignable : le parcours, comme avant.
    }
  }
  redirect(target);
}
