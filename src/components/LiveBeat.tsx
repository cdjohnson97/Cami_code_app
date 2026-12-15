"use client";

import { apiFetch } from "@/lib/api";
import { useEffect } from "react";
import { cloudEnabled } from "@/lib/cloud/config";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { receiveNotes } from "@/lib/teacherNotes";
import type { TeacherNote } from "@/lib/liveNotes";

// Signe de vie pour l'onglet « En direct » de la classe : toutes les 30 s, si un compte est connecté, la
// page visible et qu'il y a eu une action (clavier, souris, toucher) dans les 2 dernières minutes. Le
// serveur n'écrit rien si l'élève n'a pas de classe. La réponse rapporte les commentaires du prof.

const EVERY_MS = 30_000;
const IDLE_MS = 120_000;

export function LiveBeat() {
  const user = useAuthStore((s) => s.user);
  useEffect(() => {
    if (!cloudEnabled || !user) return;
    let lastAction = Date.now();
    let lastSent = 0;
    const send = () => {
      if (document.hidden || Date.now() - lastAction > IDLE_MS) return;
      lastSent = Date.now();
      const s = useAppStore.getState();
      const exerciseId = s.lastPlace?.exerciseId ?? null;
      void apiFetch("/api/presence", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ exerciseId, fails: exerciseId ? s.failedAttempts[exerciseId] ?? 0 : 0 }),
        keepalive: true,
      })
        .then((r) => (r.ok ? (r.json() as Promise<{ notes?: TeacherNote[] }>) : null))
        .then((d) => d?.notes && receiveNotes(d.notes))
        .catch(() => undefined);
    };
    const onAction = () => {
      const wasIdle = Date.now() - lastAction > IDLE_MS || Date.now() - lastSent > EVERY_MS;
      lastAction = Date.now();
      if (wasIdle) send(); // retour après une pause : tout de suite, pas 30 s plus tard
    };
    const events = ["keydown", "pointerdown", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, onAction, { passive: true }));
    send();
    const t = window.setInterval(send, EVERY_MS);
    return () => {
      window.clearInterval(t);
      events.forEach((e) => window.removeEventListener(e, onAction));
    };
  }, [user]);
  return null;
}
