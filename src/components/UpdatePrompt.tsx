"use client";

import { apiFetch } from "@/lib/api";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { applyUpdate, formatVersion, useUpdateState } from "@/lib/pwa";
import { MishkaFigure } from "./mishka/MishkaFigure";

type Incoming = { version: string; title: string } | null;

/**
 * « Une nouvelle version de KyaCode est prête » : c'est Mishka, la créatrice de Kya, qui vient le
 * dire, dès qu'une mise à jour est téléchargée (au lancement, au retour dans l'app, ou pendant
 * qu'elle reste ouverte — voir lib/pwa.ts). Elle annonce le numéro et le titre de la nouvelle
 * version (lus sur /api/version, servi par le nouveau déploiement ; hors-ligne : la date du
 * build). « Mettre à jour » recharge l'app ; « Plus tard » la laisse s'installer toute seule à la
 * prochaine ouverture. Après la mise à jour, la carte « Quoi de neuf » (WhatsNew) détaille tout.
 */
export function UpdatePrompt() {
  const { status, version } = useUpdateState();
  const reduced = !!useReducedMotion();
  const [later, setLater] = useState(false);
  const [incoming, setIncoming] = useState<Incoming>(null);
  const open = (status === "available" || status === "applying") && !later;
  const applying = status === "applying";
  const when = formatVersion(version);

  useEffect(() => {
    if (status !== "available") return;
    let alive = true;
    apiFetch("/api/version", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((v) => {
        if (alive && v && typeof v.version === "string") setIncoming({ version: v.version, title: String(v.title ?? "") });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [status]);

  const what = incoming ? `La version ${incoming.version}${incoming.title ? ` « ${incoming.title} »` : ""} est prête` : `Une nouvelle version${when ? ` (du ${when})` : ""} est prête`;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-labelledby="update-title"
          aria-describedby="update-desc"
          initial={reduced ? { opacity: 0 } : { opacity: 0, x: 80 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, x: 80 }}
          transition={{ type: "spring", stiffness: 200, damping: 24 }}
          className="fixed bottom-3 right-2 z-[80] flex w-[min(470px,calc(100vw-16px))] items-end gap-1 md:right-5"
        >
          <div className="relative min-w-0 flex-1 rounded-2xl rounded-br-sm border px-4 py-3.5" style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow-lg)" }}>
            <span className="mb-1 block text-[11.5px] font-semibold" style={{ color: "var(--accent)" }}>Mishka</span>
            <p id="update-title" className="m-0 font-display text-[15.5px] font-semibold leading-snug">
              {applying ? "J’installe la nouvelle version… 🔧" : "Psst ! J’ai amélioré KyaCode ✨"}
            </p>
            <p id="update-desc" className="m-0 mt-1 text-[13px] leading-snug" style={{ color: "var(--ink-soft)" }}>
              {applying ? "L’app redémarre dans un instant, ta progression est gardée." : `${what}. Ta progression est gardée, et je te montre les nouveautés juste après.`}
            </p>
            {!applying && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn-primary btn-sm" onClick={applyUpdate}>
                  🔄 Mettre à jour
                </button>
                <button type="button" className="btn-ghost btn-sm" onClick={() => setLater(true)}>
                  Plus tard
                </button>
              </div>
            )}
          </div>
          <div className="shrink-0">
            <MishkaFigure mood={applying ? "typing" : "wave"} size={150} reduced={reduced} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
