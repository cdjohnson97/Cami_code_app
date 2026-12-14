import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { cloudEnabled } from "@/lib/cloud/config";
import { loginUrlFor } from "@/lib/classJoin";
import { issueAppCode } from "@/lib/app/codes";
import { safeAppReturn } from "@/lib/app/token";
import { ObjectId } from "mongodb";
import OpenApp from "./OpenApp";

// /app-connexion?retour=vscode://kyacode.kyacode/auth — ouverte par l'extension VS Code dans le vrai
// navigateur. Connexion habituelle (/login), puis renvoi vers VS Code avec un code à usage unique ; le
// jeton lui-même ne passe jamais dans une adresse (voir /api/app/jeton).

export const dynamic = "force-dynamic";

export default async function AppConnexionPage({ searchParams }: { searchParams: Promise<{ retour?: string }> }) {
  const { retour: raw } = await searchParams;
  const retour = safeAppReturn(raw);
  if (!cloudEnabled || !retour) return <OpenApp state={!cloudEnabled ? "disabled" : "bad-return"} />;

  const id = (await auth())?.user?.id;
  if (!id || !ObjectId.isValid(id)) redirect(loginUrlFor(`/app-connexion?retour=${encodeURIComponent(retour)}`));

  const code = await issueAppCode(new ObjectId(id));
  return <OpenApp state="ready" href={`${retour}?code=${encodeURIComponent(code)}`} />;
}
