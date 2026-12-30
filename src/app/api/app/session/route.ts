import { encode } from "next-auth/jwt";
import { cheminEspace } from "@/lib/app/espaces";
import { bearerToken, verifyAppToken } from "@/lib/app/token";
import { cloudEnabled } from "@/lib/cloud/config";

// GET ?vers=/eleve, avec le jeton d'appareil : l'appli Android ouvre un espace du site dans sa propre fenêtre. On y pose
// le cookie de session habituel, puis on va sur la page. Le jeton est exigé dans l'en-tête, qu'un lien ou un autre site
// ne peut pas ajouter : personne ne peut ainsi connecter un navigateur à un compte choisi par un inconnu.

const JOUR = 24 * 3600;

export async function GET(request: Request) {
  if (!cloudEnabled) return Response.json({ error: "Comptes désactivés" }, { status: 404 });
  const vers = cheminEspace(new URL(request.url).searchParams.get("vers"));
  if (!vers) return Response.json({ error: "Page inconnue" }, { status: 400 });
  const secret = process.env.AUTH_SECRET ?? "";
  const id = await verifyAppToken(bearerToken(request) ?? "", secret);
  if (!id) return Response.json({ error: "Non connecté" }, { status: 401 });

  // Même nom de cookie qu'Auth.js, qui le choisit selon l'adresse publique (voir createActionURL dans @auth/core).
  const proto = process.env.AUTH_URL ? new URL(process.env.AUTH_URL).protocol : (request.headers.get("x-forwarded-proto") ?? "https").split(",")[0].trim();
  const https = proto.startsWith("https");
  const nom = `${https ? "__Secure-" : ""}authjs.session-token`;
  const valeur = await encode({ token: { sub: id }, secret, salt: nom, maxAge: JOUR });
  return new Response(null, {
    status: 303,
    headers: {
      Location: vers,
      "Set-Cookie": `${nom}=${valeur}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${JOUR}${https ? "; Secure" : ""}`,
      "Cache-Control": "no-store",
    },
  });
}
