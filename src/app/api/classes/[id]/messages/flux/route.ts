import { enterRoom } from "@/lib/cloud/classAccess";
import { listenOthers } from "@/lib/cloud/relay";
import { openStream } from "@/lib/chatStream";

// La discussion en direct : une connexion qui reste ouverte (Server-Sent Events), où le serveur envoie ce qui arrive.
// L'accès est vérifié à l'ouverture, donc revérifié à chaque reconnexion (le navigateur se reconnecte tout seul).

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const e = await enterRoom(request, (await context.params).id);
  if (e instanceof Response) return e;
  await listenOthers();
  return openStream(request, { room: e.room.key, userId: e.v.me.toHexString(), name: e.v.name });
}
