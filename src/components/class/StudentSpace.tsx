"use client";

import type { NoteReply } from "@/lib/liveNotes";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Loading, Message, Shell } from "@/components/staff/kit";

// L'espace classe de l'élève (2026-12-16) : une page par rubrique (/eleve/devoirs, /eleve/examens…), avec la même barre
// partout. Les données sont lues ici, une fois : passer d'une page à l'autre est immédiat.

export type Annonce = { id: string; title: string; content: string; createdAt: string };
export type DevoirExercise = {
  id: string;
  title: string;
  chapterId: string | null;
  chapterTitle: string;
  href?: string | null;
  custom?: boolean;
  status?: "passed" | "started" | "todo";
  late?: boolean;
  comments?: { id: string; line: number; text: string; reply?: NoteReply | null }[];
};
export type Devoir = { id: string; exercises?: DevoirExercise[]; title: string; dueDate: string | null; startAt?: string | null; endAt?: string | null; createdAt: string; passed?: number; total?: number; state?: "done" | "in_progress" | "todo" };
export type ClassBadge = { id: string; name: string; description: string; icon: string; mine?: boolean };
type Me = { id: string; role: string; classId: string | null; name: string | null; preferences?: { name?: string | null } | null };
export type Space = { me: { id: string; name: string }; classe: { id: string; code: string; name: string }; devoirs: Devoir[]; annonces: Annonce[]; badges: ClassBadge[]; now: number };

const Ctx = createContext<Space | null>(null);
export function useStudentSpace(): Space {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStudentSpace : hors de l'espace élève");
  return v;
}

type State = { space: Space } | { stop: { text: string; href: string; label: string; mood?: "wink" | "curious" } } | null;
const RELOAD_MS = 60_000;

async function read<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}

async function loadSpace(path: string): Promise<State> {
  const r = await fetch("/api/me", { cache: "no-store" });
  if (r.status === 401) return { stop: { text: "Connecte-toi pour retrouver ta classe, tes devoirs et tes annonces.", href: `/login?callbackUrl=${encodeURIComponent(path)}`, label: "Se connecter" } };
  if (!r.ok) throw new Error(String(r.status));
  const me = (await r.json()) as Me;
  if (me.role !== "student") return { stop: { text: "Cette page est réservée aux élèves.", href: me.role === "admin" ? "/admin" : "/enseignant", label: me.role === "admin" ? "Administration" : "Mon espace enseignant", mood: "wink" } };
  if (!me.classId) return { stop: { text: "Tu n’es dans aucune classe pour l’instant. Demande le code à 6 caractères à ton prof, puis écris-le dans Réglages, partie Ma classe (ou scanne son QR code).", href: "/reglages", label: "Ouvrir les réglages", mood: "curious" } };
  const id = me.classId;
  const [cls, a, d, b] = await Promise.all([
    read<{ id: string; code: string; name: string }>(`/api/classes/${id}`),
    read<{ annonces?: Annonce[] }>(`/api/annonces?classId=${id}`),
    read<{ devoirs?: Devoir[] }>(`/api/devoirs?classId=${id}`),
    read<{ badges?: ClassBadge[] }>(`/api/classes/${id}/badges`),
  ]);
  const name = me.preferences?.name || me.name?.split(" ")[0] || "";
  return { space: { me: { id: me.id, name }, classe: { id: cls.id, code: cls.code, name: cls.name }, annonces: a.annonces ?? [], devoirs: d.devoirs ?? [], badges: b.badges ?? [], now: Date.now() } };
}

export function StudentSpaceLayout({ children }: { children: ReactNode }) {
  const path = usePathname() || "/eleve";
  const [state, setState] = useState<State>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setState(await loadSpace(window.location.pathname));
      setFailed(false);
    } catch {
      setFailed(true); // ce qui est déjà affiché reste
    }
  }, []);

  useEffect(() => {
    void load(); // eslint-disable-line react-hooks/set-state-in-effect -- premier chargement
    // Retour d'un exercice, ou page restée ouverte : on relit, pour que « réussi » et les nouveautés soient justes.
    let at = Date.now();
    const tick = () => {
      if (document.hidden || Date.now() - at < RELOAD_MS - 5_000) return;
      at = Date.now();
      void load();
    };
    const t = window.setInterval(tick, RELOAD_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load]);

  return (
    <Shell>
      {state && "space" in state ? (
        <Ctx.Provider value={state.space}>
          <div key={path}>{children}</div>
        </Ctx.Provider>
      ) : state ? (
        <Message text={state.stop.text} mood={state.stop.mood}>
          <Link href={state.stop.href} className="btn-primary btn-sm no-underline">{state.stop.label}</Link>
        </Message>
      ) : failed ? (
        <Message text="Impossible de charger ta classe. Vérifie ta connexion.">
          <button type="button" className="btn-primary btn-sm" onClick={() => void load()}>Réessayer</button>
        </Message>
      ) : (
        <Loading label="Chargement de ta classe…" />
      )}
    </Shell>
  );
}
