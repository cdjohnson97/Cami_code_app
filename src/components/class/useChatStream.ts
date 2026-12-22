"use client";

import { useEffect, useRef } from "react";
import type { ChatEvent } from "@/lib/chatLive";

// La connexion en direct d'une discussion. Ouverte seulement quand la page est visible. Si elle ne passe pas (réseau
// d'école, trop de fenêtres), on relit la liste toutes les 10 s en réessayant : la discussion marche toujours.

const CHECK_MS = 10_000;
const FIRST_MS = 3_000; // rien reçu au bout de ce délai : on lit la liste sans attendre le direct
const SILENCE_MS = 60_000; // le serveur parle toutes les 25 s ; au-delà, la connexion est morte sans le dire

type Handlers = { /** lire toute la liste */ load: () => Promise<void> | void; receive: (e: ChatEvent) => void; /** la page est quittée ou cachée */ leave: () => void };

export function useChatStream(url: string, handlers: Handlers) {
  const h = useRef(handlers);
  useEffect(() => {
    h.current = handlers;
  });

  useEffect(() => {
    let es: EventSource | null = null;
    let live = false;
    let heard = 0;
    let first: ReturnType<typeof setTimeout> | undefined;

    function close() {
      clearTimeout(first);
      es?.close();
      es = null;
      live = false;
    }
    function open() {
      close();
      heard = Date.now();
      first = setTimeout(() => !live && void h.current.load(), FIRST_MS);
      es = new EventSource(url);
      es.onmessage = (e) => {
        heard = Date.now();
        const ev = JSON.parse(e.data as string) as ChatEvent;
        if (ev.type === "pret") {
          live = true;
          void h.current.load();
        } else if (ev.type !== "ping") h.current.receive(ev);
      };
      es.onerror = () => {
        live = false; // le navigateur se reconnecte seul, sauf si le serveur a refusé
      };
    }
    function onVisibility() {
      if (document.visibilityState === "visible") return open();
      h.current.leave();
      close();
    }

    if (document.visibilityState === "visible") open();
    const check = setInterval(() => {
      if (!es) return;
      const refused = es.readyState === EventSource.CLOSED;
      if (!live) void h.current.load();
      if (refused || Date.now() - heard > SILENCE_MS) open();
    }, CHECK_MS);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(check);
      h.current.leave();
      close();
    };
  }, [url]);
}
