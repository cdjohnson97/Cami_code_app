// La version servie par le serveur EN CE MOMENT (le dernier déploiement). Quand un nouveau service
// worker attend, la page (ancienne version) demande ici le numéro et le titre de la nouvelle, pour
// que Mishka les annonce. /api n'est jamais intercepté par le service worker.
import { RELEASES } from "@/lib/changelog";

export const dynamic = "force-dynamic";

export function GET() {
  const { version, title } = RELEASES[0];
  return Response.json({ version, title }, { headers: { "Cache-Control": "no-store" } });
}
