import type { ChatEvent } from "./chatLive";
import { subscribe, type Listener } from "./realtime";

// La réponse qui reste ouverte pour une discussion en direct. L'accès doit être vérifié avant (route `messages/flux`).

const PING_MS = 25_000; // sans rien à dire, un hébergeur coupe vite une connexion
const LIFE_MS = 10 * 60_000; // puis on ferme : le navigateur revient, avec un accès revérifié et une liste relue

export function openStream(request: Request, who: Pick<Listener, "room" | "userId" | "name">): Response {
  const text = new TextEncoder();
  let out: ReadableStreamDefaultController<Uint8Array> | null = null;
  const write = (s: string) => {
    try {
      out?.enqueue(text.encode(s));
    } catch {
      stop();
    }
  };
  const send = (ev: ChatEvent) => write(`data: ${JSON.stringify(ev)}\n\n`);
  const leave = subscribe({ ...who, send, close: () => stop() });
  if (!leave) return Response.json({ error: "Trop de fenêtres ouvertes" }, { status: 429 });

  const ping = setInterval(() => send({ type: "ping" }), PING_MS);
  // Un peu de hasard : une classe entière ne se reconnecte pas à la même seconde.
  const end = setTimeout(() => stop(), LIFE_MS + Math.random() * 120_000);
  function stop() {
    clearInterval(ping);
    clearTimeout(end);
    leave?.();
    const c = out;
    out = null;
    try {
      c?.close();
    } catch {
      // déjà fermée par le navigateur
    }
  }
  request.signal.addEventListener("abort", stop);
  if (request.signal.aborted) stop();

  const body = new ReadableStream<Uint8Array>({
    start(c) {
      out = c;
      write("retry: 3000\n\n");
      send({ type: "pret" });
    },
    cancel: stop,
  });
  // `no-transform` : sinon la compression garde les messages en réserve. `X-Accel-Buffering` : pareil pour un nginx devant.
  return new Response(body, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" } });
}
