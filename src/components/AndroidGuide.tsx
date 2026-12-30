"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ANDROID_APK } from "@/lib/androidApk";

// Installer l'appli Android pas à pas. Une appli hors du Play Store demande quelques gestes qu'on ne devine pas : chaque étape
// dit ce que le téléphone va afficher. À l'infinitif : la fenêtre s'ouvre aussi sur l'accueil commun, où l'on vouvoie.

const STEPS: { title: string; text: ReactNode }[] = [
  { title: "Télécharger l’appli", text: <>Le téléphone peut dire que ce type de fichier est risqué : il le dit pour toute appli qui ne vient pas du Play Store. Toucher <b>Télécharger quand même</b>.</> },
  { title: "Ouvrir le fichier", text: <>Toucher la notification <b>kyacode.apk</b> en haut de l’écran. Elle a disparu ? Le fichier est dans l’appli <b>Fichiers</b>, dossier <b>Téléchargements</b>.</> },
  { title: "Autoriser l’installation", text: <>La première fois, toucher <b>Paramètres</b>, activer <b>Autoriser cette source</b>, puis revenir en arrière. Cette autorisation peut être retirée après.</> },
  { title: "Installer et ouvrir", text: <>Toucher <b>Installer</b>, puis <b>Ouvrir</b>. Il reste à se connecter une fois avec le même compte pour retrouver sa progression.</> },
];

export function AndroidGuide({ onClose }: { onClose: (done: boolean) => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const done = useRef(false);
  useEffect(() => box.current?.showModal(), []);
  const next = () => {
    if (step < STEPS.length - 1) return setStep(step + 1);
    done.current = true;
    box.current?.close();
  };

  return (
    <dialog
      ref={box}
      role="dialog"
      aria-labelledby="guide-appli"
      onClose={() => onClose(done.current)}
      onClick={(e) => e.target === box.current && box.current.close()}
      className="fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[88dvh] w-full max-w-[520px] overflow-y-auto rounded-t-3xl border-0 p-0 backdrop:bg-[rgba(5,20,40,.5)] sm:bottom-6 sm:rounded-3xl"
      style={{ background: "var(--paper)", color: "var(--ink)" }}
    >
      <div className="p-5">
        <div className="flex items-start gap-3">
          <h2 id="guide-appli" className="m-0 flex-1 text-[21px] leading-tight">Installer l’appli KyaCode</h2>
          <button type="button" aria-label="Fermer" className="-mr-2 -mt-2 h-11 w-11 flex-none rounded-full text-[16px]" style={{ color: "var(--ink-soft)" }} onClick={() => box.current?.close()}>✕</button>
        </div>
        <ol className="m-0 mt-3 flex list-none flex-col gap-1 p-0">
          {STEPS.map((s, i) => {
            const now = i === step;
            return (
              <li key={s.title} aria-current={now ? "step" : undefined} className="flex gap-3 rounded-2xl px-3 py-2.5" style={{ background: now ? "var(--accent-soft)" : "transparent" }}>
                <span aria-hidden className="flex h-7 w-7 flex-none items-center justify-center rounded-full text-[14px] font-bold" style={now ? { background: "var(--accent)", color: "var(--accent-ink)" } : { background: "var(--bg-soft)", color: i < step ? "var(--success-ink)" : "var(--ink-soft)" }}>
                  {i < step ? "✓" : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <button type="button" className="block min-h-7 w-full text-left text-[15.5px] font-semibold" style={{ color: now ? "var(--ink)" : "var(--ink-soft)" }} onClick={() => setStep(i)}>{s.title}</button>
                  {now && (
                    <>
                      <p className="m-0 mt-1 text-[14px] leading-relaxed">{s.text}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {i === 0 ? (
                          // Le clic lance le téléchargement ; on montre la suite juste après (un lien retiré trop tôt ne téléchargerait pas).
                          <a href={ANDROID_APK.url} download className="btn-primary no-underline" onClick={() => window.setTimeout(next, 600)}>Télécharger ({ANDROID_APK.size} Mo)</a>
                        ) : (
                          <button type="button" className="btn-primary btn-sm" onClick={next}>{i === STEPS.length - 1 ? "Terminé" : "C’est fait"}</button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </dialog>
  );
}
