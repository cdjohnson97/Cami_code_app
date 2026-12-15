"use client";

import { apiFetch } from "@/lib/api";
import { useEffect, useSyncExternalStore } from "react";
import { cloudEnabled } from "@/lib/cloud/config";
import { useAuthStore } from "@/store/useAuthStore";

// Les nouveautés de la classe de l'élève connecté·e (GET /api/eleve/nouveautes), partagées par le menu et
// l'accueil : une seule requête, relue toutes les 2 minutes tant que la page est visible.

export type ClassNews = {
  classId: string | null;
  className?: string;
  total: number;
  counts?: { devoirs: number; annonces: number; badges: number; messages: number; defi?: number };
  defi?: { title: string; endAt: number; href: string | null } | null;
  devoirs?: { id: string; title: string; exam: boolean; when: string; count: number }[];
  annonces?: { id: string; title: string; content: string; createdAt: string }[];
  badges?: { id: string; name: string; icon: string }[];
};

let value: ClassNews | null = null;
const subs = new Set<() => void>();
let timer: number | null = null;
let users = 0;

async function refresh() {
  const r = await apiFetch("/api/eleve/nouveautes", { cache: "no-store" }).catch(() => null);
  value = r?.ok ? ((await r.json()) as ClassNews) : null;
  subs.forEach((f) => f());
}

export function useClassNews(): ClassNews | null {
  const user = useAuthStore((s) => s.user);
  const role = useAuthStore((s) => s.role);
  const active = cloudEnabled && !!user && role !== "teacher" && role !== "admin";
  useEffect(() => {
    if (!active) return;
    users++;
    if (users === 1) {
      void refresh();
      timer = window.setInterval(() => document.visibilityState === "visible" && void refresh(), 120_000);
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
