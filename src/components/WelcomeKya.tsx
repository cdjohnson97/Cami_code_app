"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { accord } from "@/lib/genre";
import type { Gender, MascotMood } from "@/lib/types";
import { Mascot } from "./Mascot";
import { GenderChoice } from "./GenderChoice";

/** Kya's line, typed letter by letter like in « L'histoire de Kya ». Remount (key) to restart. */
function Typed({ text, reduced }: { text: string; reduced: boolean }) {
  const [n, setN] = useState(reduced ? text.length : 0);
  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => {
      setN((v) => {
        if (v >= text.length) window.clearInterval(id);
        return Math.min(text.length, v + 1);
      });
    }, 28);
    return () => window.clearInterval(id);
  }, [text, reduced]);
  return (
    <span aria-label={text}>
      <span aria-hidden>{text.slice(0, n)}</span>
      <span aria-hidden style={{ visibility: "hidden" }}>{text.slice(n)}</span>
    </span>
  );
}

/**
 * First questions to the learner (name, then « prêt » or « prête »), asked by Kya herself, in the
 * spirit of her story. Shown once, until `nameAsked`; never on the story page, which asks the name
 * itself. Someone who has not heard the story yet can go and listen to it first.
 */
export function WelcomeKya() {
  const nameAsked = useAppStore((s) => s.nameAsked);
  const setName = useAppStore((s) => s.setName);
  const setGender = useAppStore((s) => s.setGender);
  const storySeen = useAppStore((s) => s.kyaStorySeen);
  const goTo = useAppStore((s) => s.goTo);
  const reduced = !!useReducedMotion();
  const [step, setStep] = useState<"name" | "gender">("name");
  const [draft, setDraft] = useState("");
  const [name, setNameDraft] = useState<string | null>(null);
  const [gender, setGenderDraft] = useState<Gender>(null);

  if (nameAsked) return null;

  const line =
    step === "name"
      ? "Coucou ! Moi, c'est Kya, et je vais t'accompagner dans ton voyage. Et toi, comment tu t'appelles ?"
      : name
        ? `Enchantée, ${name} ! 🤝 Et quand je te parle, je dis plutôt…`
        : "D'accord, on garde le mystère 🕶️ Et quand je te parle, je dis plutôt…";
  const mood: MascotMood = step === "name" ? "wave" : "clap";
  const ready = accord(gender, "Prêt", "Prête", "Prêt·e");

  function submitName(value: string | null) {
    setNameDraft(value);
    setStep("gender");
  }

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-5"
      style={{ background: "rgba(20,18,28,0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-kya-title"
    >
      <motion.div
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 24 }}
        className="rounded-2xl border p-6 max-w-[420px] w-full"
        style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow-lg)" }}
      >
        <h2 id="welcome-kya-title" className="sr-only">Bienvenue sur KyaCode</h2>
        <div className="flex justify-center">
          <Mascot mood={mood} size={110} interactive={false} />
        </div>

        {/* Kya's speech bubble, the same voice as in her story */}
        <div
          className="relative mt-2 rounded-2xl border px-4 py-3"
          style={{ background: "var(--bg)", borderColor: "var(--line)" }}
          aria-live="polite"
        >
          <span
            className="absolute -top-[7px] left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-l border-t"
            style={{ background: "var(--bg)", borderColor: "var(--line)" }}
            aria-hidden
          />
          <div className="text-[11px] font-bold uppercase tracking-wide mb-1" style={{ color: "var(--accent)" }}>Kya</div>
          <p className="font-display text-[17px] leading-snug" style={{ color: "var(--ink)" }}>
            <Typed key={line} text={line} reduced={reduced} />
          </p>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {step === "name" ? (
            <motion.form
              key="name"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mt-4"
              onSubmit={(e) => {
                e.preventDefault();
                submitName(draft.trim().slice(0, 30) || null);
              }}
            >
              <label className="block text-[13.5px] font-semibold mb-1.5" htmlFor="welcome-name">Ton prénom</label>
              <div className="flex gap-2">
                <input
                  id="welcome-name"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={30}
                  autoComplete="off"
                  autoFocus
                  placeholder="Ex. : Awa"
                  className="flex-1 min-w-0 rounded-[9px] border px-3 py-2.5 text-[16px] outline-none"
                  style={{ borderColor: "var(--line-strong)", background: "var(--bg)", color: "var(--ink)" }}
                />
                <button type="submit" className="btn-primary btn-sm">C&apos;est moi !</button>
              </div>
              <button
                type="button"
                className="mt-2 text-[13px] underline"
                style={{ color: "var(--ink-faint)" }}
                onClick={() => submitName(null)}
              >
                Je préfère garder le mystère
              </button>
            </motion.form>
          ) : (
            <motion.div
              key="gender"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mt-4"
            >
              <GenderChoice value={gender} onChange={setGenderDraft} />
              <div className="mt-4 flex items-center justify-between gap-3">
                <button type="button" className="btn-ghost btn-sm" onClick={() => setStep("name")}>← Mon prénom</button>
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  onClick={() => {
                    setGender(gender);
                    setName(name);
                  }}
                >
                  {ready}, on y va ! 🚀
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {!storySeen && (
          <div className="mt-5 border-t pt-4 text-center" style={{ borderColor: "var(--line)" }}>
            <button type="button" className="btn-ghost btn-sm" onClick={() => goTo("kya")}>
              🤖 Écouter d&apos;abord l&apos;histoire de Kya
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}
