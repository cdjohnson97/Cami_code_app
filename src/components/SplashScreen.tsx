"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Mascot } from "./Mascot";
import { estAppli } from "@/lib/plateforme";

// Launch screen: shown once per app launch (per browser session — not on every navigation or
// reload), over the app while it finishes loading, then it fades away onto the page.

const SESSION_KEY = "cami_splash_shown";
const MIN_DURATION_MS = 1900;
// Logiciel PC et appli Android : Kya salue et « KyaCode » s'écrit lettre par lettre (demande de l'utilisateur) ;
// un peu plus long, pour que le mot ait le temps de s'écrire. Le site garde l'écran sans texte.
const MIN_DURATION_APP_MS = 2700;
const LETTRES = [..."KyaCode"];
const MIN_DURATION_REDUCED_MS = 500;

export function shouldShowSplash(): boolean {
  try {
    return sessionStorage.getItem(SESSION_KEY) !== "1";
  } catch {
    return true;
  }
}

export function SplashScreen({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const reduced = useReducedMotion();
  const [appli] = useState(estAppli);
  const minDuration = reduced ? MIN_DURATION_REDUCED_MS : appli ? MIN_DURATION_APP_MS : MIN_DURATION_MS;
  const [minElapsed, setMinElapsed] = useState(false);
  // Kya walks in from the left, then stops and waves. No text: the mascot is the brand.
  // En mouvement réduit, pas de marche : Kya est « arrivée » d'emblée.
  const [walkedIn, setWalkedIn] = useState(false);
  const arrived = walkedIn || Boolean(reduced);

  useEffect(() => {
    const t = window.setTimeout(() => setMinElapsed(true), minDuration);
    return () => window.clearTimeout(t);
  }, [minDuration]);

  useEffect(() => {
    if (reduced) return;
    const t = window.setTimeout(() => setWalkedIn(true), 950);
    return () => window.clearTimeout(t);
  }, [reduced]);

  // Leave once the animation has played AND the app behind is ready (state restored).
  useEffect(() => {
    if (!minElapsed || !ready) return;
    try {
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      // storage unavailable: the splash will simply show again next time
    }
    onDone();
  }, [minElapsed, ready, onDone]);

  return (
    <motion.div
      role="status"
      aria-label="Chargement de KyaCode"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: reduced ? 1 : 1.04 }}
      transition={{ duration: reduced ? 0.2 : 0.45, ease: "easeInOut" }}
      className="fixed inset-0 z-[300] flex flex-col items-center justify-center px-6"
      style={{ background: "var(--bg)" }}
    >
      {/* Entrance: Kya walks in from the left (legs animated by the 3D walk cycle), then waves. */}
      <motion.div
        initial={reduced ? false : { opacity: 0, x: -180 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.95, ease: [0.3, 0, 0.2, 1] }}
      >
        <Mascot
          mood={arrived ? "wave" : "happy"}
          size={128}
          interactive={false}
          variant="3d"
          walking={!arrived && !reduced}
        />
      </motion.div>

      {appli && (
        <div aria-hidden className="mt-5 flex font-display text-[44px] font-semibold leading-none tracking-tight">
          {LETTRES.map((l, i) => (
            <motion.span
              key={i}
              initial={reduced ? false : { opacity: 0, y: 26, scale: 0.6, rotate: -8 }}
              animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
              transition={{ delay: 1.05 + i * 0.09, type: "spring", stiffness: 420, damping: 16 }}
              style={{ color: i < 3 ? "var(--ink)" : "var(--accent)", display: "inline-block" }}
            >
              {l}
            </motion.span>
          ))}
        </div>
      )}

      <div className="w-[140px] h-[5px] rounded-full overflow-hidden mt-8" style={{ background: "var(--line)" }}>
        <motion.div
          className="h-full rounded-full"
          style={{ background: "var(--accent)" }}
          initial={{ width: "0%" }}
          animate={{ width: "100%" }}
          transition={{ duration: minDuration / 1000, ease: "easeInOut" }}
        />
      </div>
    </motion.div>
  );
}
