"use client";

import { useEffect } from "react";
import { useAppStore } from "@/store/useAppStore";
import { pontNatif } from "@/lib/plateforme";
import { prochainsRappels } from "@/lib/rappels";

// Logiciel PC / Android seulement (monté par AppShell) : reprogramme les rappels locaux à chaque visite.
export function RappelsNatifs() {
  const lastVisitDay = useAppStore((s) => s.lastVisitDay);
  const streak = useAppStore((s) => s.streak);
  const prenom = useAppStore((s) => s.name);
  const gender = useAppStore((s) => s.gender);
  useEffect(() => {
    void pontNatif()?.programmerRappels(prochainsRappels({ lastVisitDay, streak, prenom: prenom || null, gender }, Date.now()));
  }, [lastVisitDay, streak, prenom, gender]);
  return null;
}
