"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useReducedMotion } from "framer-motion";
import { MishkaFigure } from "@/components/mishka/MishkaFigure";
import type { MishkaMood } from "@/components/mishka/Mishka3D";

// Sous 640 px, l'en-tête n'a pas la place (PageHeader y cache son personnage) : il se tient en bas de l'écran.
const PHONE = "(max-width: 639px)";
const subscribePhone = (cb: () => void) => {
  const mq = window.matchMedia(PHONE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/**
 * Le Professeur sur l'accueil enseignant : il salue, applaudit quand un devoir vient d'être terminé,
 * regarde autour de lui tant qu'un·e élève est bloqué·e, et sinon prépare ses copies au fax.
 */
export function ProfWelcome({ stuck, finished }: { stuck: boolean; finished: number }) {
  const reduced = !!useReducedMotion();
  const phone = useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE).matches, () => false);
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

  const figure = <MishkaFigure prof mood={gesture ?? (stuck ? "look" : "fax")} size={phone ? 140 : 170} reduced={reduced} onReady={() => setReady(true)} />;
  if (!phone) return figure;
  // Le bloc de 112 px laisse la fin de la page défiler au-dessus de lui ; il ne bloque jamais un toucher.
  return createPortal(
    <div className="h-28" aria-hidden="true">
      <div data-professeur-mobile className="pointer-events-none fixed bottom-1 right-1 z-30">{figure}</div>
    </div>,
    document.body,
  );
}
