"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { onAndroid } from "@/lib/androidApk";
import { useInstallState } from "@/lib/pwa";
import { AndroidGuide } from "./AndroidGuide";

const DISMISSED_KEY = "cami_app_banner_dismissed";

function readDismissed() {
  try {
    return localStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Small "install the app" banner — phones only (hidden from md up), gone for good once closed (per
 * device). Android: our app (APK), step by step (AndroidGuide). iPhone: Apple only allows adding the
 * site to the home screen. Réglages keeps the full card.
 */
export function InstallBanner() {
  const { installed, ios } = useInstallState();
  const [dismissed, setDismissed] = useState(readDismissed);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [guide, setGuide] = useState(false);
  const [android] = useState(onAndroid);

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // storage unavailable: hidden for this visit only
    }
  }

  const visible = !installed && !dismissed && (android || ios);

  return (
    <>
    {guide && <AndroidGuide onClose={(done) => { setGuide(false); if (done) dismiss(); }} />}
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 28 }}
          role="region"
          aria-label="Installer l'application"
          className="md:hidden fixed left-3 right-3 bottom-3 z-[90] rounded-2xl border px-4 py-3"
          style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow-lg)" }}
        >
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- tiny static icon */}
            <img src="/icons/icon-192.png" alt="" width={36} height={36} className="flex-none rounded-[9px]" />
            <div className="flex-1 min-w-0 text-[13.5px] leading-snug">
              <b>{android ? "L’appli KyaCode" : "KyaCode sur ton iPhone"}</b>
              <span className="block" style={{ color: "var(--ink-soft)" }}>{android ? "Pour coder même sans connexion." : "Sur l’écran d’accueil, même sans connexion."}</span>
            </div>
            {android ? (
              <button className="btn-primary btn-sm" onClick={() => setGuide(true)}>Installer</button>
            ) : (
              <button className="btn-primary btn-sm" onClick={() => setShowIosHelp((v) => !v)}>Comment ?</button>
            )}
            <button
              aria-label="Fermer"
              onClick={dismiss}
              className="flex-none w-8 h-8 rounded-full text-[15px] cursor-pointer border-none"
              style={{ background: "none", color: "var(--ink-faint)" }}
            >
              ✕
            </button>
          </div>
          {showIosHelp && (
            <p className="text-[13px] mt-2.5 mb-0" style={{ color: "var(--ink-soft)" }}>
              Touche <b>Partager</b> (le carré avec une flèche ↑) en bas de Safari, puis <b>« Sur l&apos;écran d&apos;accueil »</b>.
            </p>
          )}
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );
}
