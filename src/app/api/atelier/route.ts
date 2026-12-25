import { currentUserId } from "@/lib/app/requestUser";
import { MAX_FILE, MAX_SENT, relayHeaders, relayTarget, spend } from "@/lib/linux/relay";
import { rateLimit } from "@/lib/rateLimit";

// Le relais Internet du vrai Linux (/vrai-linux) : ?url=<adresse>. Compte obligatoire, sites choisis, lecture seule,
// volume limité (lib/linux/relay.ts). Les refus sont en 403, jamais 401 : git demanderait un mot de passe à l'élève.

const no = (text: string, status = 403) => new Response(`${text}\n`, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

async function relay(request: Request) {
  // Seulement demandé par du code de notre page : ouvert comme une page, un site étranger s'afficherait sous notre adresse.
  if (request.headers.get("sec-fetch-site") !== "same-origin" || request.headers.get("sec-fetch-dest") !== "empty") return no("Le relais ne sert qu'à l'atelier Linux.");
  const user = await currentUserId();
  if (!user) return no("Connecte-toi à KyaCode pour utiliser Internet dans l'atelier.");
  if (!rateLimit(`atelier:${user}`, 200, 10 * 60_000)) return no("Trop de demandes. Attends quelques minutes.", 429);
  if (!spend(user, 0)) return no("Tu as beaucoup téléchargé aujourd'hui. Reviens demain.", 429);

  let next = new URL(request.url).searchParams.get("url");
  let body: ArrayBuffer | undefined;
  if (request.method === "POST") {
    if (Number(request.headers.get("content-length") ?? 0) > MAX_SENT) return no("C'est trop gros à envoyer.", 413);
    body = await request.arrayBuffer();
    if (body.byteLength > MAX_SENT) return no("C'est trop gros à envoyer.", 413);
  }
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(90_000)]);
  try {
    for (let hop = 0; hop < 5; hop++) {
      const target = relayTarget(next, request.method);
      if ("error" in target) return no(target.error);
      const res = await fetch(target.url, { method: request.method, headers: relayHeaders(request.headers), body, redirect: "manual", signal, cache: "no-store" });
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location) {
        void res.body?.cancel();
        next = new URL(location, target.url).href; // chaque étape est revérifiée
        continue;
      }
      if (res.status === 401) {
        void res.body?.cancel();
        return no("Ce projet n'existe pas, ou il est privé. Le relais ne transmet jamais de mot de passe.");
      }
      if (Number(res.headers.get("content-length") ?? 0) > MAX_FILE) {
        void res.body?.cancel();
        return no("Ce fichier est trop gros pour l'atelier.", 413);
      }
      // Jamais le type d'origine, sauf ceux de git : une page étrangère ne doit pas pouvoir s'exécuter chez nous.
      const type = res.headers.get("content-type") ?? "";
      const headers = {
        "Content-Type": /^application\/x-git-[a-z-]+$/.test(type) ? type : "application/octet-stream",
        "Content-Disposition": "attachment",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store, no-transform",
      };
      return new Response(res.body?.pipeThrough(meter(user)) ?? null, { status: res.status, headers });
    }
    return no("Ce site renvoie trop de fois ailleurs.", 502);
  } catch {
    return no("Le site ne répond pas.", 502);
  }
}

/** Compte ce qui passe, et coupe au-delà de la limite. */
function meter(user: string) {
  let size = 0;
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, out) {
      size += chunk.byteLength;
      if (!spend(user, chunk.byteLength) || size > MAX_FILE) out.error(new Error("limite atteinte"));
      else out.enqueue(chunk);
    },
  });
}

export { relay as GET, relay as HEAD, relay as POST };
