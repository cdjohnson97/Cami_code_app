"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { MishkaFigure } from "@/components/mishka/MishkaFigure";
import type { MishkaMood } from "@/components/mishka/Mishka3D";

/**
 * Le Professeur sur l'accueil enseignant : il salue, applaudit quand un devoir vient d'être terminé,
 * regarde autour de lui tant qu'un·e élève est bloqué·e, et sinon prépare ses copies au fax.
 */
export function ProfWelcome({ stuck, finished }: { stuck: boolean; finished: number }) {
  const reduced = !!useReducedMotion();
  const [gesture, setGesture] = useState<MishkaMood | null>("wave");
  const [seen, setSeen] = useState(0);
  const [ready, setReady] = useState(false); // son salut attend que la 3D soit chargée

  // Un devoir terminé de plus depuis le dernier applaudissement : il applaudit (après son salut).
  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => {
      setGesture(finished > seen ? "clap" : null);
      setSeen(finished);
    }, gesture ? 4000 : 0);
    return () => window.clearTimeout(t);
  }, [ready, gesture, finished, seen]);

  return <MishkaFigure prof mood={gesture ?? (stuck ? "look" : "fax")} size={170} reduced={reduced} onReady={() => setReady(true)} />;
}
