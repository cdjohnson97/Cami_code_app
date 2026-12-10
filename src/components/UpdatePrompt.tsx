"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { applyUpdate, formatVersion, useUpdateState } from "@/lib/pwa";
import { Mascot } from "./Mascot";

/**
 * « Une nouvelle version de KyaCode est prête » : Kya le propose dès qu'une mise à jour est
 * téléchargée (au lancement, au retour dans l'app, ou pendant qu'elle reste ouverte — voir
 * lib/pwa.ts). « Mettre à jour » recharge l'app sur la nouvelle version ; « Plus tard » la
 * laisse s'installer toute seule à la prochaine ouverture.
 */
export function UpdatePrompt() {
  const { status, version } = useUpdateState();
  const reduced = !!useReducedMotion();
  const [later, setLater] = useState(false);
  const open = (status === "available" || status === "applying") && !later;
  const applying = status === "applying";
  const when = formatVersion(version);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-labelledby="update-title"
          aria-describedby="update-desc"
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 40, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: 30, scale: 0.97 }}
          transition={{ type: "spring", stiffness: 260, damping: 24 }}
          className="fixed bottom-4 left-1/2 z-[80] flex w-[min(440px,calc(100vw-24px))] -translate-x-1/2 items-center gap-3 rounded-2xl border px-4 py-3.5 md:left-auto md:right-6 md:translate-x-0"
          style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow-lg)" }}
        >
          <div className="shrink-0">
            <Mascot mood={applying ? "coding" : "idea"} size={58} />
          </div>
          <div className="min-w-0 flex-1">
            <p id="update-title" className="m-0 font-display text-[15.5px] font-semibold leading-snug">
              {applying ? "Mise à jour en cours…" : "Une nouvelle version de KyaCode est prête ✨"}
            </p>
            <p id="update-desc" className="m-0 mt-0.5 text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
              {applying ? "L’app redémarre dans un instant." : `Ta progression est gardée.${when ? ` Version du ${when}.` : ""}`}
            </p>
            {!applying && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button type="button" className="btn-primary btn-sm" onClick={applyUpdate}>
                  🔄 Mettre à jour
                </button>
                <button type="button" className="btn-ghost btn-sm" onClick={() => setLater(true)}>
                  Plus tard
                </button>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
