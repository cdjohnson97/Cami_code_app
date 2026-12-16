"use client";

import { apiFetch } from "@/lib/api";
import { useEffect, useSyncExternalStore } from "react";
import type { NewsCounts, StudentNotif } from "@/lib/classNews";
import { cloudEnabled } from "@/lib/cloud/config";
import { useAuthStore } from "@/store/useAuthStore";

// Les nouveautés de la classe de l'élève connecté·e (GET /api/eleve/nouveautes), partagées par le menu et
// l'accueil : une seule requête, relue toutes les minutes tant que la page est visible.

export type ClassNews = {
  classId: string | null;
  className?: string;
  total: number;
  counts?: NewsCounts & { defi?: number };
  now?: number;
  /** La liste de la cloche (lib/classNews.ts, `studentNotifs`). */
  notifs?: StudentNotif[];
  defi?: { title: string; endAt: number; href: string | null } | null;
  devoirs?: { id: string; title: string; exam: boolean; when: string; count: number }[];
  annonces?: { id: string; title: string; content: string; createdAt: string }[];
  badges?: { id: string; name: string; icon: string }[];
};

let value: ClassNews | null = null;
const subs = new Set<() => void>();
let timer: number | null = null;
let users = 0;

export async function refreshClassNews() {
  const r = await apiFetch("/api/eleve/nouveautes", { cache: "no-store" }).catch(() => null);
  value = r?.ok ? ((await r.json()) as ClassNews) : null;
  subs.forEach((f) => f());
}

/** Rubriques ouvertes = vues, sur le compte (les pastilles s'effacent partout). */
export async function markClassSeen(...keys: ("devoirs" | "annonces" | "badges" | "commentaires")[]) {
  const c = value?.counts;
  if (!c || !keys.some((k) => c[k])) return;
  await apiFetch("/api/eleve/nouveautes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keys }) }).catch(() => null);
  await refreshClassNews();
}

/** `always` : dans l'espace classe, où le compte du parcours (useAuthStore) n'est pas chargé. */
export function useClassNews(always = false): ClassNews | null {
  const user = useAuthStore((s) => s.user);
  const role = useAuthStore((s) => s.role);
  const active = cloudEnabled && (always || (!!user && role !== "teacher" && role !== "admin"));
  useEffect(() => {
    if (!active) return;
    users++;
    if (users === 1) {
      void refreshClassNews();
      timer = window.setInterval(() => document.visibilityState === "visible" && void refreshClassNews(), 60_000);
    }
    return () => {
      users--;
      if (!users && timer) window.clearInterval(timer);
    };
  }, [active]);
  const v = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => value,
    () => null,
  );
  return active ? v : null;
}

/** Petite pastille rouge avec le nombre (rien à 0). */
export function newsBadgeLabel(n: number) {
  return n > 9 ? "9+" : String(n);
}
