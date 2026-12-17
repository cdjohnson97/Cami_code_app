import { cloudEnabled } from "@/lib/cloud/config";
import { checkDeadlines } from "@/lib/cloud/deadlines";
import { checkRappels } from "@/lib/cloud/rappels";

// Appelée chaque heure par .github/workflows/rappels.yml : rappels « reviens coder », devoirs bientôt dus ou en retard.
// Publique sans danger : elle ne dit rien, ne regarde qu'une fois toutes les 5 minutes, et chaque rappel part une seule fois.
export const dynamic = "force-dynamic";

export function GET() {
  if (cloudEnabled) {
    checkDeadlines();
    checkRappels();
  }
  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
