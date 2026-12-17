"use client";

import { useEffect } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { pontNatif } from "@/lib/plateforme";
import { prochainsRappels } from "@/lib/rappels";

// Logiciel PC / Android seulement (monté par AppShell) : reprogramme les rappels locaux quand l'élève travaille. Ils partent
// sans internet. Pas de rappel pour un compte prof ou admin.
export function RappelsNatifs() {
  const lastVisitDay = useAppStore((s) => s.lastVisitDay);
  const lastPlace = useAppStore((s) => s.lastPlace);
  const completed = useAppStore((s) => s.completed);
  const heure = useAppStore((s) => s.rappelHeure);
  const prenom = useAppStore((s) => s.name);
  const role = useAuthStore((s) => s.role);
  useEffect(() => {
    // `lastPlace` change à chaque frappe : on attend une pause.
    const t = setTimeout(() => {
      const s = useAppStore.getState();
      const prof = role === "teacher" || role === "admin";
      void pontNatif()?.programmerRappels(prof ? [] : prochainsRappels({ ...s, heure: s.rappelHeure }, Date.now()));
    }, 2000);
    return () => clearTimeout(t);
  }, [lastVisitDay, lastPlace, completed, heure, prenom, role]);
  return null;
}
