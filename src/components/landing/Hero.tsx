"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { highlightCode } from "@/lib/highlight";
import { GESTURE_MOOD, runAtelier } from "@/lib/kyaAtelier";
import { DEFAULT_LOOK, type KyaLook } from "@/lib/kyaLook";
import type { MascotMood } from "@/lib/types";
import { Mascot } from "../Mascot";

/** La bande de Kya autour du titre : place (% de l'écran), taille, flou de profondeur. Les `wide` sont cachées sur téléphone. */
const BAND: { x: number; y: number; size: number; look: KyaLook; blur?: number; wide?: boolean }[] = [
  { x: 6, y: 15, size: 84, look: { color: "corail", outfit: "casquette" } },
  { x: 17, y: 24, size: 52, look: { color: "violet", outfit: "aucune" }, blur: 2, wide: true },
  { x: 10, y: 42, size: 102, look: { color: "emeraude", outfit: "lunettes" }, wide: true },
  { x: 3, y: 62, size: 64, look: { color: "soleil", outfit: "noeud" }, blur: 3, wide: true },
  { x: 15, y: 74, size: 87, look: { color: "rose", outfit: "couronne" }, wide: true },
  { x: 7, y: 91, size: 67, look: { color: "nuit", outfit: "toque" } },
  { x: 27, y: 92, size: 55, look: { color: "bleu", outfit: "cape" }, blur: 2 },
  { x: 94, y: 14, size: 78, look: { color: "violet", outfit: "lunettes" } },
  { x: 83, y: 26, size: 55, look: { color: "soleil", outfit: "aucune" }, blur: 3, wide: true },
  { x: 90, y: 43, size: 96, look: { color: "corail", outfit: "noeud" }, wide: true },
  { x: 97, y: 63, size: 61, look: { color: "bleu", outfit: "casque" }, blur: 2, wide: true },
  { x: 85, y: 75, size: 90, look: { color: "emeraude", outfit: "foulard" }, wide: true },
  { x: 93, y: 91, size: 70, look: { color: "rose", outfit: "casquette" } },
  { x: 73, y: 93, size: 52, look: { color: "soleil", outfit: "cape" }, blur: 2 },
];

/** La fin du titre, qui change toute seule : tout ce que KyaCode apprend. */
const SKILLS = [
  "se former à l’intelligence artificielle.", "travailler de façon intelligente.", "automatiser ses tâches au travail.", "apprendre les algorithmes.",
  "créer des modèles d’intelligence artificielle.", "faire parler les données.", "créer des agents intelligents.", "se former à l’ingénierie informatique.",
  "se préparer aux métiers d’avenir.", "travailler pour le monde entier.",
];

function Headline({ reduced }: { reduced: boolean }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const t = window.setInterval(() => setI((n) => (n + 1) % SKILLS.length), 2600);
    return () => window.clearInterval(t);
  }, [reduced]);
  return (
    <h1 id="titre-accueil" className="m-0 pt-2 text-[clamp(34px,5.4vw,64px)] leading-[1.06] tracking-[-0.02em]">
      {/* lecteurs d'écran : la phrase entière, une seule fois */}
      <span className="sr-only">Ici, on apprend à {SKILLS.map((t) => t.slice(0, -1)).join(", ")}.</span>
      <span aria-hidden="true">
        <span className="block">Ici, on apprend à</span>
        {/* toutes les fins, invisibles, dans la même case : elle prend la hauteur de la plus longue, et la page ne saute pas */}
        <span className="relative grid overflow-hidden text-[0.86em]">
          {SKILLS.map((t) => <span key={t} className="invisible text-balance [grid-area:1/1]">{t}</span>)}
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={i} className="absolute inset-x-0 top-0 text-balance" style={{ color: "var(--accent)" }} initial={{ y: "40%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: "-40%", opacity: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
              {SKILLS[i]}
            </motion.span>
          </AnimatePresence>
        </span>
      </span>
    </h1>
  );
}

const TRIES = ['kya.danser()', 'kya.peindre("corail")', 'kya.porter("couronne")', 'kya.dire("Mbote !")'];
const FIRST = "kya.saluer()";

/** Ce que l'ordre du visiteur a changé : appliqué à Kya tout de suite, puis à toute la bande, de proche en proche. */
type Order = { n: number; mood: MascotMood | null; look: Partial<KyaLook> };

function Friend({ f, order }: { f: (typeof BAND)[number]; order: Order }) {
  const [now, setNow] = useState<Order>(order);
  const dx = Math.abs(f.x - 50);
  useEffect(() => {
    const t = window.setTimeout(() => setNow(order), 120 + (dx * 9) + Math.abs(f.y - 40) * 3);
    return () => window.clearTimeout(t);
  }, [order, dx, f.y]);
  return (
    <motion.span
      aria-hidden="true"
      className={`pointer-events-none absolute ${f.wide ? "hidden lg:block" : ""}`}
      style={{ left: `${f.x}%`, top: `${f.y}%`, marginLeft: -f.size / 2, marginTop: -f.size / 2, filter: f.blur ? `blur(${f.blur}px)` : undefined }}
      initial={{ opacity: 0, scale: 0.2, x: (50 - f.x) * 6, y: (45 - f.y) * 4 }}
      animate={{ opacity: f.blur ? 0.75 : 1, scale: 1, x: 0, y: 0 }}
      transition={{ type: "spring", stiffness: 60, damping: 13, delay: 0.15 + dx / 160 }}
    >
      <Mascot variant="2d" interactive={false} size={f.size} mood={now.mood ?? "idle"} look={{ ...f.look, ...now.look }} />
    </motion.span>
  );
}

export function Hero({ onEnter }: { onEnter: () => void }) {
  const reduced = !!useReducedMotion();
  const zone = useRef<HTMLElement>(null);
  const seen = useInView(zone);
  const [line, setLine] = useState(reduced ? FIRST : "");
  const [order, setOrder] = useState<Order>({ n: 0, mood: null, look: {} });
  const [said, setSaid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timers = useRef<number[]>([]);
  const touched = useRef(false);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  const stop = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  const play = (code: string) => {
    stop();
    setError(null);
    setSaid(null);
    const r = runAtelier(code, { ...DEFAULT_LOOK, ...order.look }, () => true);
    let at = 0;
    for (const e of r.events) {
      later(() => {
        if (e.kind === "dire") setSaid(e.text.slice(0, 44));
        else setOrder((o) => ({ n: o.n + 1, mood: e.kind === "geste" ? GESTURE_MOOD[e.gesture] : "happy", look: e.kind === "peindre" ? { ...o.look, color: e.color } : e.kind === "porter" ? { ...o.look, outfit: e.outfit } : o.look }));
      }, at);
      at += e.kind === "geste" || e.kind === "dire" ? 1500 : 800;
    }
    if (!r.ok) later(() => setError(r.text), at);
    later(() => { setOrder((o) => ({ ...o, mood: null })); setSaid(null); }, at + 1600);
  };
  const playRef = useRef(play);
  useEffect(() => { playRef.current = play; });

  // Une seule démonstration, à l'arrivée : la ligne s'écrit, et Kya salue.
  useEffect(() => {
    const own = timers.current;
    if (!reduced) {
      [...FIRST].forEach((_, i) => own.push(window.setTimeout(() => { if (!touched.current) setLine(FIRST.slice(0, i + 1)); }, 900 + i * 75)));
      own.push(window.setTimeout(() => { if (!touched.current) playRef.current(FIRST); }, 900 + FIRST.length * 75 + 350));
    }
    return () => { own.forEach((t) => window.clearTimeout(t)); timers.current.forEach((t) => window.clearTimeout(t)); };
  }, [reduced]);

  const take = () => {
    if (!touched.current) stop();
    touched.current = true;
  };
  const look = { ...DEFAULT_LOOK, ...order.look };

  return (
    <section ref={zone} id="accueil" aria-labelledby="titre-accueil" className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 pb-24 pt-36 text-center lg:pt-48">
      {seen && BAND.map((f, i) => <Friend key={i} f={f} order={order} />)}
      <div className="relative z-10 flex w-full max-w-[780px] flex-col items-center">
        <Mascot size={132} mood={order.mood ?? "idle"} look={look} wander={false} speechBubble={said ?? undefined} talking={!!said} />
        <Headline reduced={reduced} />
        <p className="m-0 mt-4 max-w-[52ch] text-balance text-[clamp(17px,1.6vw,20px)] leading-relaxed" style={{ color: "var(--ink-soft)" }}>
          Une seule plateforme pour les étudiants, les indépendants, les lycées, les universités et les professionnels en quête d’évolution. Essayez&nbsp;: Kya obéit à une ligne de code.
        </p>

        <form className="mt-6 w-full max-w-[560px]" onSubmit={(e) => { e.preventDefault(); take(); play(line); }}>
          <div className="relative flex items-center rounded-[16px] p-1.5 pl-5 focus-within:outline-2 focus-within:outline-offset-3" style={{ background: "var(--editor-bg)", outlineColor: "var(--accent)" }}>
            <span className="relative min-w-0 flex-1 overflow-hidden text-left font-mono text-[16px] leading-[44px]">
              <span aria-hidden="true" className="pointer-events-none block h-11 whitespace-pre [font-variant-ligatures:none]" style={{ color: "var(--editor-ink)" }} dangerouslySetInnerHTML={{ __html: highlightCode(line, "python") }} />
              <input
                aria-label="Une ligne de code pour Kya"
                value={line}
                maxLength={46}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                autoComplete="off"
                onFocus={take}
                onChange={(e) => { take(); setLine(e.target.value); }}
                className="absolute inset-0 w-full border-0 bg-transparent p-0 font-mono text-[16px] text-transparent outline-none [font-variant-ligatures:none]"
                style={{ caretColor: "var(--editor-ink)" }}
              />
            </span>
            <button className="min-h-11 shrink-0 rounded-[11px] px-5 text-[15px] font-semibold" style={{ background: "#7CC4F2", color: "#0B2540" }}>Exécuter</button>
          </div>
          <p role="status" className="m-0 min-h-6 pt-2 text-[14.5px]" style={{ color: "var(--error)" }}>{error}</p>
        </form>
        <div className="flex flex-wrap justify-center gap-x-1 gap-y-0.5" role="group" aria-label="Exemples à lancer">
          {TRIES.map((t) => (
            <button key={t} type="button" onClick={() => { take(); setLine(t); play(t); }} className="min-h-10 rounded-full px-3 font-mono text-[13.5px] hover:bg-[var(--accent-soft)]" style={{ color: "var(--accent)" }}>{t}</button>
          ))}
        </div>
        <button type="button" onClick={onEnter} className="btn-primary mt-5 !rounded-full !px-7 !py-3.5 !text-[16.5px]">Choisir mon espace</button>
      </div>
    </section>
  );
}
