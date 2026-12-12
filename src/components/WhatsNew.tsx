"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { APP_RELEASE, RELEASES, formatReleaseDate, releasesToShow, type Release } from "@/lib/changelog";
import { MishkaFigure } from "./mishka/MishkaFigure";

/** Dernière version dont l'élève a vu la carte, sur cet appareil. */
const SEEN_KEY = "cami_seen_release";
/** Réglages → « Voir les nouveautés » ouvre la carte à la demande. */
export const WHATS_NEW_EVENT = "cami-whats-new";
export const openWhatsNew = () => window.dispatchEvent(new Event(WHATS_NEW_EVENT));

function readSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}
function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, APP_RELEASE);
  } catch {
    /* stockage indisponible : la carte reviendra, rien de grave */
  }
}

// Carte ouverte ? (AppShell retire alors la Mishka des visites : une seule Mishka à l'écran.)
let openNow = false;
const OPEN_EVENT = "cami-whats-new-open";
function setOpenNow(v: boolean) {
  if (openNow === v) return;
  openNow = v;
  window.dispatchEvent(new Event(OPEN_EVENT));
}
const subscribeOpen = (cb: () => void) => {
  window.addEventListener(OPEN_EVENT, cb);
  return () => window.removeEventListener(OPEN_EVENT, cb);
};
export const useWhatsNewOpen = () => useSyncExternalStore(subscribeOpen, () => openNow, () => false);

/**
 * « Quoi de neuf » : après une mise à jour, Mishka présente la version (numéro, date, titre) et ce
 * qu'elle apporte (`lib/changelog.ts`). Une fois par version et par appareil. Un tout nouveau
 * visiteur ne la voit pas (la version est notée en silence). Montée par AppShell hors des histoires
 * plein écran et après l'écran de lancement.
 */
export function WhatsNew() {
  const reduced = !!useReducedMotion();
  const knownUser = useAppStore((s) => s.nameAsked);
  const [list, setList] = useState<Release[]>([]);

  useEffect(() => {
    const show = releasesToShow(readSeen(), knownUser);
    if (show.length) {
      // Une fois par version : l'évènement « nouvelle version installée » ne se déduit pas de l'état.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setList(show);
    } else markSeen();
    const open = () => setList(RELEASES.slice(0, 3));
    window.addEventListener(WHATS_NEW_EVENT, open);
    return () => window.removeEventListener(WHATS_NEW_EVENT, open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => {
    markSeen();
    setList([]);
  };
  const latest = list[0];
  useEffect(() => {
    setOpenNow(!!latest);
    return () => setOpenNow(false);
  }, [latest]);

  return (
    <AnimatePresence>
      {latest && (
        <motion.div
          key="whats-new"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[170] flex items-end justify-center p-3 sm:items-center"
          style={{ background: "rgba(10,20,35,0.5)" }}
          onClick={close}
          onKeyDown={(e) => e.key === "Escape" && close()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="whats-new-title"
            initial={reduced ? false : { y: 40, scale: 0.96, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { y: 30, opacity: 0 }}
            transition={{ type: "spring", stiffness: 240, damping: 24 }}
            className="relative flex max-h-[88vh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl border"
            style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow-lg)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-end gap-3 px-5 pt-4" style={{ background: "color-mix(in srgb, var(--accent) 10%, var(--paper))" }}>
              <MishkaFigure mood="cheer" size={130} reduced={reduced} />
              <div className="min-w-0 flex-1 pb-4">
                <span className="inline-block rounded-full px-2.5 py-0.5 text-[12px] font-bold text-white" style={{ background: "var(--accent)" }}>
                  Version {latest.version}
                </span>
                <h2 id="whats-new-title" className="m-0 mt-1.5 font-display text-[21px] font-bold leading-tight">
                  {latest.title}
                </h2>
                <p className="m-0 mt-1 text-[13px]" style={{ color: "var(--ink-soft)" }}>
                  Mishka : « KyaCode vient d’être mis à jour. Voilà ce que j’ai ajouté pour toi ! »
                </p>
              </div>
            </div>
            <div className="overflow-y-auto px-5 py-4">
              {list.map((r, k) => (
                <section key={r.version} className={k ? "mt-4 border-t pt-4" : ""} style={{ borderColor: "var(--line)" }}>
                  {k > 0 && (
                    <h3 className="m-0 mb-2 text-[14.5px] font-semibold">
                      {r.title} <span className="font-normal" style={{ color: "var(--ink-soft)" }}>· version {r.version}</span>
                    </h3>
                  )}
                  <ul className="m-0 list-none space-y-2 p-0">
                    {r.items.map((it, i) => (
                      <motion.li
                        key={i}
                        initial={reduced ? false : { opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: reduced ? 0 : 0.25 + (k * 3 + i) * 0.1 }}
                        className="flex gap-2.5 text-[14.5px] leading-snug"
                      >
                        <span aria-hidden="true" className="text-[18px]">{it.emoji}</span>
                        <span>{it.text}</span>
                      </motion.li>
                    ))}
                  </ul>
                  <p className="m-0 mt-2 text-[12px]" style={{ color: "var(--ink-faint)" }}>Publiée le {formatReleaseDate(r.date)}</p>
                </section>
              ))}
            </div>
            <div className="flex justify-end border-t px-5 py-3" style={{ borderColor: "var(--line)" }}>
              <button type="button" className="btn-primary" onClick={close} autoFocus>
                Super, c’est parti ! 🚀
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
