"use client";

import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { detectWebgl, Mascot } from "./Mascot";
import { MISHKA_READY, MISHKA_STILL } from "@/lib/mishkaAssets";

// Mishka works beside Kya, as if she were still designing her (three.js: lazy)
const Mishka3D = lazy(() => import("./mishka/Mishka3D"));
const noSubscribe = () => () => {};
const DESIGN_LINES = [
  "Je règle les antennes de Kya… 📡",
  "Nouvelle version de Kya : elle apprend encore plus vite !",
  "Kya, ne bouge pas, je teste ta mise à jour.",
  "Hmm, ce petit bug dans ses bras… je l'ai !",
  "Et si je lui apprenais à danser la rumba ? 💃",
  "Tout ce que tu codes ici, Kya l'apprend aussi.",
];

/** Mishka standing at her laptop, now and then a word about the Kya she is designing. */
function MishkaAtWork({ wide, dark, reduced }: { wide: boolean; dark: boolean; reduced: boolean }) {
  const look = useAppStore((s) => s.mishkaLook);
  const webgl = useSyncExternalStore(noSubscribe, detectWebgl, () => false);
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => {
    if (reduced) return;
    let i = Math.floor(Math.random() * DESIGN_LINES.length);
    let hide = 0;
    const iv = window.setInterval(() => {
      i = (i + 1) % DESIGN_LINES.length;
      setLine(DESIGN_LINES[i]);
      hide = window.setTimeout(() => setLine(null), 3800);
    }, 10_000);
    return () => {
      window.clearInterval(iv);
      window.clearTimeout(hide);
    };
  }, [reduced]);
  const size = wide ? 232 : 180;
  return (
    <div className="absolute" style={{ left: "42%", bottom: 4, transform: "translateX(-50%)", zIndex: 1 }} aria-label="Mishka, la créatrice de Kya, au travail">
      <AnimatePresence>
        {line && (
          <motion.p
            key={line}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute left-[62%] top-1 z-10 m-0 w-max max-w-[200px] rounded-xl rounded-bl-sm border px-2.5 py-1 text-[12px] font-semibold"
            style={{ background: "var(--paper)", borderColor: "var(--line)", color: "var(--ink)" }}
          >
            {line}
          </motion.p>
        )}
      </AnimatePresence>
      {reduced || !webgl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={MISHKA_STILL} alt="" style={{ height: size * 0.92, width: "auto" }} />
      ) : (
        <Suspense fallback={<div style={{ width: size * 0.7, height: size }} />}>
          <Mishka3D look={look} mood="typing" size={size} reduced={reduced} dark={dark} facing={-1} />
        </Suspense>
      )}
    </div>
  );
}
import { useAppStore } from "@/store/useAppStore";
import { useResolvedTheme } from "@/lib/theme";
import type { MascotMood } from "@/lib/types";

/**
 * Kya's office, above the sandbox: her desk and laptop, a coffee machine, a window on Brazzaville
 * and the river. She lives her day on her own — codes, stretches, fetches a coffee and drinks it,
 * looks out of the window, dances, naps — and the learner can ask for a break. When the sandbox
 * runs a program she reacts (`event`: a success jumps for joy, an error makes her think).
 *
 * Kya is the real mascot (3D when possible); positions are percentages of the scene's width, so it
 * works at any size. Behind the desk's front, her legs are hidden: she « sits ».
 */

export type DeskEvent = { kind: "ok" | "error"; key: number; line?: number } | null;

type Spot = "desk" | "coffee" | "window" | "middle";
const X: Record<Spot, number> = { desk: 23, coffee: 83, window: 53, middle: 62 };

type Pose = { x: number; dur: number; seated: boolean; walking: boolean; facing: -1 | 0 | 1; mood: MascotMood; say: string | null; mug: boolean; hop: number };

type Routine = "work" | "coffee" | "window" | "dance" | "nap";
const CHIPS: { id: Routine; label: string }[] = [
  { id: "work", label: "💻 Au travail" },
  { id: "coffee", label: "☕ Pause café" },
  { id: "window", label: "🪟 La fenêtre" },
  { id: "dance", label: "💃 Danse" },
  { id: "nap", label: "😴 Sieste" },
];
/** What she does on her own, in turn, between two work sessions. */
const DAY: Routine[] = ["coffee", "window", "dance", "coffee", "nap"];

const WALK_MS_PER_PCT = 42;

export function KyaDesk({ event, wide }: { event: DeskEvent; wide: boolean }) {
  const reduced = !!useReducedMotion();
  const theme = useAppStore((s) => s.theme);
  const dark = useResolvedTheme(theme) === "dark";
  const [pose, setPose] = useState<Pose>({ x: X.desk, dur: 0, seated: true, walking: false, facing: 0, mood: "coding", say: null, mug: false, hop: 0 });
  const [brewing, setBrewing] = useState(false);
  const run = useRef(0);
  const xRef = useRef(X.desk);
  const size = wide ? 132 : 104;

  const set = (p: Partial<Pose>) => setPose((s) => ({ ...s, ...p }));
  const wait = (ms: number, id: number) => new Promise<boolean>((r) => window.setTimeout(() => r(run.current === id), ms));

  const walkTo = useCallback(async (spot: Spot, id: number) => {
    const to = X[spot];
    const from = xRef.current;
    if (Math.abs(to - from) < 1) return run.current === id;
    xRef.current = to;
    const ms = Math.abs(to - from) * WALK_MS_PER_PCT;
    setPose((s) => ({ ...s, seated: false, walking: true, facing: to > from ? 1 : -1, x: to, dur: ms / 1000, say: null }));
    const ok = await wait(ms, id);
    if (ok) setPose((s) => ({ ...s, walking: false, facing: 0 }));
    return ok;
  }, []);

  const routine = useCallback(
    async (r: Routine, id: number): Promise<boolean> => {
      if (r === "work") {
        if (!(await walkTo("desk", id))) return false;
        set({ seated: true, mood: "coding", mug: false, say: "Au boulot ! 💻" });
        if (!(await wait(2200, id))) return false;
        set({ say: null });
        return wait(6500, id);
      }
      // she is at her desk: she gets up and stretches first
      if (xRef.current === X.desk) {
        set({ seated: false, mood: "lift", say: "Allez, je m'étire un peu ! 🙆" });
        if (!(await wait(1500, id))) return false;
      }
      if (r === "coffee") {
        if (!(await walkTo("coffee", id))) return false;
        set({ mood: "think", say: "Un petit café de Brazza… ☕" });
        setBrewing(true);
        if (!(await wait(2000, id))) return false;
        setBrewing(false);
        set({ mug: true, mood: "happy", say: "Mmmh, ça réveille ! ✨" });
        if (!(await wait(2600, id))) return false;
        set({ hop: Date.now(), mood: "celebrate", say: "Plein d'énergie ! ⚡" });
        return wait(1400, id);
      }
      if (r === "window") {
        if (!(await walkTo("window", id))) return false;
        set({ mood: "curious", say: "La vue sur le fleuve Congo… magnifique. 🌊" });
        return wait(3400, id);
      }
      if (r === "dance") {
        if (!(await walkTo("middle", id))) return false;
        set({ mood: "victory", say: "Un pas de rumba ! 💃🎶" });
        if (!(await wait(1600, id))) return false;
        set({ hop: Date.now() });
        return wait(1800, id);
      }
      // nap: back at the desk, head on the keyboard
      if (!(await walkTo("desk", id))) return false;
      set({ seated: true, mood: "sleep", mug: false, say: "Zzz… 😴" });
      return wait(4200, id);
    },
    [walkTo],
  );

  /** Her day: work, a break, work, another break… (until another routine is asked for). */
  const live = useCallback(
    async (first: Routine | null) => {
      const id = ++run.current;
      setBrewing(false);
      let k = 0;
      if (first && !(await routine(first, id))) return;
      for (;;) {
        if (!(await routine("work", id))) return;
        if (!(await routine(DAY[k++ % DAY.length], id))) return;
      }
    },
    [routine],
  );

  useEffect(() => {
    if (reduced) return;
    const counter = run;
    const t = window.setTimeout(() => void live(null), 0);
    return () => {
      window.clearTimeout(t);
      counter.current++; // stops her day
    };
  }, [reduced, live]);

  // the sandbox ran a program: she reacts where she is, then goes on with her day
  useEffect(() => {
    if (!event) return;
    const id = ++run.current;
    const t = window.setTimeout(() => {
      setBrewing(false);
      if (event.kind === "ok") set({ hop: Date.now(), mood: "celebrate", say: "Ton programme marche ! 🎉" });
      else set({ mood: "think", say: event.line ? `Hmm… regarde la ligne ${event.line}. 🔍` : "Hmm… il y a une erreur. 🔍" });
      void wait(2600, id).then((ok) => ok && !reduced && void live(null));
    }, 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new event
  }, [event?.key]);

  const ask = (r: Routine) => {
    if (reduced) return;
    void live(r);
  };

  const wall = dark ? "linear-gradient(#1A2C44, #15243A)" : "linear-gradient(#E8F1FA, #DCE9F5)";
  const floor = dark ? "#0F1B2C" : "#C9D9EA";

  return (
    <div>
      <div className="relative w-full overflow-hidden rounded-3xl border select-none" style={{ height: wide ? 250 : 210, background: wall, borderColor: "var(--line)" }}>
        {/* the window, on Brazzaville and the river */}
        <svg className="absolute" style={{ left: `${X.window}%`, top: 18, width: wide ? 150 : 110, transform: "translateX(-50%)" }} viewBox="0 0 150 100" aria-hidden="true">
          <rect x={2} y={2} width={146} height={96} rx={8} fill={dark ? "#24405F" : "#FFFFFF"} />
          <rect x={8} y={8} width={134} height={84} rx={4} fill={dark ? "#0B1A33" : "#BEE3FA"} />
          {dark ? (
            <circle cx={118} cy={26} r={9} fill="#F6E7A8" />
          ) : (
            <circle cx={118} cy={26} r={10} fill="#FFD166" />
          )}
          {/* the river Congo */}
          <rect x={8} y={70} width={134} height={22} fill={dark ? "#123456" : "#3F8FC9"} />
          <path d="M 8 74 Q 40 70 70 75 T 142 73" stroke={dark ? "#2C5C8C" : "#8CC6EE"} strokeWidth={2} fill="none" />
          {/* the city, and the Nabemba tower */}
          <g fill={dark ? "#1E3352" : "#5B7FA6"}>
            <rect x={14} y={52} width={14} height={18} />
            <rect x={30} y={46} width={11} height={24} />
            <rect x={44} y={22} width={12} height={48} />
            <rect x={48} y={16} width={4} height={8} />
            <rect x={60} y={50} width={16} height={20} />
            <rect x={80} y={56} width={12} height={14} />
            <rect x={95} y={48} width={14} height={22} />
          </g>
          {dark && [16, 47, 50, 63, 98].map((x, i) => <rect key={i} x={x} y={i % 2 ? 30 : 56} width={2} height={2} fill="#F6E7A8" />)}
          <line x1={75} y1={8} x2={75} y2={92} stroke={dark ? "#24405F" : "#FFFFFF"} strokeWidth={3} />
        </svg>

        {/* a plant */}
        <svg className="absolute" style={{ left: "4%", bottom: 34, width: wide ? 46 : 36 }} viewBox="0 0 40 60" aria-hidden="true">
          <path d="M 20 40 Q 6 30 8 12 Q 18 22 20 40 Q 22 18 32 8 Q 34 28 20 40" fill="#2E9E6A" />
          <path d="M 10 40 L 30 40 L 27 58 L 13 58 Z" fill="#C77700" />
        </svg>

        {/* the coffee machine */}
        <div className="absolute" style={{ left: `${X.coffee + 9}%`, bottom: 34, transform: "translateX(-50%)" }} aria-hidden="true">
          <AnimatePresence>
            {brewing && !reduced && (
              <motion.div className="absolute -top-6 left-1/2 -translate-x-1/2 text-[18px]" initial={{ opacity: 0, y: 6 }} animate={{ opacity: [0, 1, 0], y: [6, -8, -18] }} exit={{ opacity: 0 }} transition={{ duration: 1, repeat: Infinity }}>
                ♨️
              </motion.div>
            )}
          </AnimatePresence>
          <svg width={wide ? 54 : 42} viewBox="0 0 50 70">
            <rect x={4} y={4} width={42} height={62} rx={6} fill={dark ? "#3A4C63" : "#4A5568"} />
            <rect x={10} y={10} width={30} height={12} rx={3} fill={brewing ? "#7CE0A8" : "#1F2937"} />
            <rect x={16} y={30} width={18} height={4} rx={2} fill="#1F2937" />
            <rect x={18} y={48} width={14} height={14} rx={2} fill="#FFFFFF" />
            {brewing && <rect x={24} y={34} width={2} height={14} fill="#6B3E1F" />}
          </svg>
        </div>

        {/* the floor */}
        <div className="absolute inset-x-0 bottom-0" style={{ height: 40, background: floor }} />

        {/* Mishka, at work beside Kya */}
        {MISHKA_READY && <MishkaAtWork wide={wide} dark={dark} reduced={reduced} />}

        {/* Kya */}
        <motion.div
          className="absolute"
          style={{ bottom: 22, x: "-50%", zIndex: 2 }}
          initial={false}
          animate={{ left: `${pose.x}%`, y: pose.seated ? (wide ? 18 : 14) : 0 }}
          transition={{
            left: { duration: reduced ? 0 : pose.dur, ease: "linear" },
            y: { type: "spring", stiffness: 180, damping: 18 },
          }}
        >
          <motion.div key={pose.hop} initial={false} animate={pose.hop && !reduced ? { y: [0, -30, 0, -10, 0] } : {}} transition={{ duration: 0.75, ease: "easeOut" }}>
            <AnimatePresence>
              {pose.say && (
                <motion.div
                  key={pose.say}
                  initial={{ opacity: 0, y: 6, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4 }}
                  // centred above her, or on the side that stays inside the room
                  className={`absolute bottom-full z-10 -mb-1 whitespace-nowrap rounded-xl border px-2.5 py-1 text-[12px] font-semibold ${
                    pose.x > 66 ? "right-0" : pose.x < 30 ? "left-0" : "left-1/2 -translate-x-1/2"
                  }`}
                  style={{ background: "var(--paper)", borderColor: "var(--line)", color: "var(--ink)", boxShadow: "var(--shadow)" }}
                >
                  {pose.say}
                </motion.div>
              )}
            </AnimatePresence>
            <Mascot mood={pose.mood} size={size} walking={pose.walking} facing={pose.facing} wander={false} interactive={false} />
            {/* her coffee */}
            {pose.mug && (
              <motion.div className="absolute" style={{ right: size * 0.02, top: size * 0.5 }} initial={{ scale: 0 }} animate={{ scale: 1 }} aria-hidden="true">
                <svg width={size * 0.24} viewBox="0 0 30 30">
                  <path d="M 4 9 L 22 9 L 20 27 L 6 27 Z" fill="#FFFFFF" stroke="#C9D4DE" strokeWidth={1.2} />
                  <path d="M 22 12 Q 29 13 26 20 Q 24 22 21 21" stroke="#C9D4DE" strokeWidth={2} fill="none" />
                  <rect x={7} y={14} width={12} height={4} fill="#014F86" />
                  {!reduced && (
                    <motion.path d="M 10 6 Q 8 2 11 -2 M 15 6 Q 13 2 16 -2" stroke="#9AA9B8" strokeWidth={1.4} fill="none" animate={{ opacity: [0.2, 0.9, 0.2], y: [0, -2, 0] }} transition={{ duration: 1.4, repeat: Infinity }} />
                  )}
                </svg>
              </motion.div>
            )}
          </motion.div>
        </motion.div>

        {/* the desk (in front of her: she sits behind it) */}
        <div className="absolute" style={{ left: `${X.desk}%`, bottom: 14, transform: "translateX(-50%)", zIndex: 3, width: wide ? 230 : 170 }} aria-hidden="true">
          {/* code that rises from the laptop while she works */}
          <AnimatePresence>
            {pose.seated && pose.mood === "coding" && !reduced && (
              <motion.div className="absolute left-[66%] -top-12 font-mono text-[11px] font-bold" style={{ color: "var(--accent)" }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                {["def", "{ }", "print", "if", "for"].map((t, i) => (
                  <motion.span key={t} className="absolute whitespace-nowrap" style={{ left: (i % 3) * 22 }} animate={{ y: [30, -20], opacity: [0, 1, 0] }} transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.5, ease: "easeOut" }}>
                    {t}
                  </motion.span>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
          <svg viewBox="0 0 230 80" className="w-full">
            {/* the laptop, seen from behind, with its sticker */}
            <path d="M 76 18 L 134 18 L 139 40 L 71 40 Z" fill={dark ? "#9FB3C8" : "#8A9BAE"} />
            <circle cx={105} cy={29} r={5.5} fill="var(--accent)" />
            <rect x={102.5} y={23} width={5} height={3} rx={1} fill="#FFFFFF" />
            {/* a mug on the desk when she's not holding it */}
            {!pose.mug && (
              <g>
                <path d="M 178 26 L 192 26 L 190 40 L 180 40 Z" fill="#FFFFFF" stroke="#C9D4DE" />
                <rect x={181} y={30} width={8} height={3} fill="var(--accent)" />
              </g>
            )}
            {/* the desk */}
            <rect x={0} y={40} width={230} height={12} rx={3} fill={dark ? "#7A5A3C" : "#B98552"} />
            <rect x={6} y={52} width={218} height={28} fill={dark ? "#5E4430" : "#9E6E42"} />
            <rect x={20} y={58} width={60} height={6} rx={3} fill={dark ? "#7A5A3C" : "#B98552"} />
          </svg>
        </div>
      </div>

      {/* ask her for something */}
      {!reduced && (
        <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Demander quelque chose à Kya">
          {CHIPS.map((c) => (
            <button key={c.id} onClick={() => ask(c.id)} className="rounded-full border px-2.5 py-1 text-[12px] font-semibold" style={{ borderColor: "var(--line-strong)", color: "var(--ink-soft)", background: "var(--paper)" }}>
              {c.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
