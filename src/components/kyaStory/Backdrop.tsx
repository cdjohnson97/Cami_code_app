"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { Backdrop as BackdropId } from "./types";

/** Full-page background of each scene, cross-faded, with a little decor that matches the story. */

const BG: Record<BackdropId, string> = {
  night: "radial-gradient(ellipse 90% 70% at 50% 25%, #16426A 0%, #0A2238 55%, #051424 100%)",
  hello: "radial-gradient(ellipse 80% 70% at 35% 30%, var(--accent-soft) 0%, var(--bg) 70%)",
  algo: "radial-gradient(ellipse 80% 70% at 30% 30%, var(--part-algo-soft) 0%, var(--bg) 72%)",
  python: "radial-gradient(ellipse 80% 70% at 30% 30%, var(--part-python-soft) 0%, var(--bg) 72%)",
  avance: "radial-gradient(ellipse 80% 70% at 30% 30%, var(--part-avance-soft) 0%, var(--bg) 72%)",
  ia: "radial-gradient(ellipse 80% 70% at 30% 30%, var(--part-ia-soft) 0%, var(--bg) 72%)",
  secret: "radial-gradient(circle at 30% 40%, var(--accent-soft) 0%, var(--bg) 45%, color-mix(in srgb, var(--accent) 16%, var(--bg)) 100%)",
  finale: "linear-gradient(160deg, var(--accent-soft) 0%, var(--bg) 45%, var(--part-ia-soft) 100%)",
};

/** Floating words in the background of the code scenes. */
const GLYPHS: Partial<Record<BackdropId, { words: string[]; color: string }>> = {
  hello: { words: ["👋", "✨", "🤖", "💬", "✨", "👋"], color: "var(--accent)" },
  algo: { words: ["SI", "=", "500", "+", "ALORS", "POUR", "FINSI", "€", "✈️", "?"], color: "var(--part-algo)" },
  python: { words: ["print", "if", ":", "for", "🐍", "range", "def", "( )", "\"\"", "#"], color: "var(--part-python)" },
  avance: { words: ["class", "def", "self", "( )", "[ ]", "{ }", "🧩", "return", "__init__"], color: "var(--part-avance)" },
  ia: { words: ["🧠", "Σ", "0.72", "✓", "✗", "🍬", "📊", "1", "0"], color: "var(--part-ia)" },
  secret: { words: ["✨", "🤫", "Assistant", "✨", "\"Kya\"", "💙"], color: "var(--accent)" },
  finale: { words: ["🚀", "✨", "⭐", "🎉", "💙", "⭐", "✨", "🌟"], color: "var(--accent)" },
};

/** Deterministic pseudo-random in [0, 1): same decor on every render (rendering stays pure). */
const rnd = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function Stars({ reduced }: { reduced: boolean }) {
  return (
    <>
      {Array.from({ length: 46 }, (_, i) => {
        const size = 1 + rnd(i, 3) * 2.4;
        return (
          <motion.span
            key={i}
            className="absolute rounded-full"
            style={{ left: `${rnd(i, 1) * 100}%`, top: `${rnd(i, 2) * 80}%`, width: size, height: size, background: "#DCEBFA" }}
            animate={reduced ? { opacity: 0.7 } : { opacity: [0.15, 0.95, 0.15] }}
            transition={{ duration: 2 + rnd(i, 4) * 3, repeat: Infinity, delay: rnd(i, 5) * 3 }}
          />
        );
      })}
      <span className="absolute text-[54px] right-[9%] top-[9%] select-none" style={{ filter: "drop-shadow(0 0 18px rgba(220,235,250,0.5))" }}>🌙</span>
    </>
  );
}

function Glyphs({ id, reduced }: { id: BackdropId; reduced: boolean }) {
  const set = GLYPHS[id];
  if (!set) return null;
  return (
    <>
      {Array.from({ length: 16 }, (_, i) => {
        const word = set.words[i % set.words.length];
        return (
          <motion.span
            key={i}
            className="absolute font-mono font-bold select-none"
            style={{
              left: `${4 + rnd(i, 7) * 92}%`,
              top: `${6 + rnd(i, 8) * 86}%`,
              color: set.color,
              fontSize: 14 + rnd(i, 9) * 18,
              opacity: 0.14,
            }}
            animate={reduced ? {} : { y: [0, -26, 0], rotate: [0, rnd(i, 10) * 16 - 8, 0], opacity: [0.08, 0.22, 0.08] }}
            transition={{ duration: 6 + rnd(i, 11) * 6, repeat: Infinity, ease: "easeInOut", delay: rnd(i, 12) * 4 }}
          >
            {word}
          </motion.span>
        );
      })}
    </>
  );
}

/** Python scene: the plane of the trip crosses the sky now and then. */
function Plane() {
  return (
    <motion.span
      className="absolute text-[42px] select-none"
      style={{ top: "14%", left: 0 }}
      initial={{ x: "-12vw", y: 40, rotate: -8 }}
      animate={{ x: "112vw", y: [40, -10, 20], rotate: [-8, -14, -6] }}
      transition={{ duration: 7, ease: "easeInOut", repeat: Infinity, repeatDelay: 5 }}
    >
      ✈️
    </motion.span>
  );
}

/** IA scene: a faint network whose links light up in turn. */
function Network({ reduced }: { reduced: boolean }) {
  const nodes = Array.from({ length: 14 }, (_, i) => ({ x: 5 + rnd(i, 21) * 90, y: 8 + rnd(i, 22) * 84 }));
  const links = nodes.flatMap((a, i) => nodes.slice(i + 1).filter((b) => Math.hypot(a.x - b.x, a.y - b.y) < 30).map((b) => [a, b] as const));
  return (
    <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
      {links.map(([a, b], i) => (
        <motion.line
          key={i}
          x1={a.x} y1={a.y} x2={b.x} y2={b.y}
          stroke="var(--part-ia)"
          strokeWidth={0.18}
          animate={reduced ? { opacity: 0.25 } : { opacity: [0.1, 0.55, 0.1] }}
          transition={{ duration: 3 + rnd(i, 23) * 3, repeat: Infinity, delay: rnd(i, 24) * 3 }}
        />
      ))}
      {nodes.map((n, i) => (
        <circle key={i} cx={n.x} cy={n.y} r={0.7} fill="var(--part-ia)" opacity={0.35} />
      ))}
    </svg>
  );
}

export function Backdrop({ id, reduced }: { id: BackdropId; reduced: boolean }) {
  return (
    <div className="fixed inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <AnimatePresence initial={false}>
        <motion.div
          key={id}
          className="absolute inset-0"
          style={{ background: BG[id] }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.9 }}
        >
          {id === "night" && <Stars reduced={reduced} />}
          {id === "ia" && <Network reduced={reduced} />}
          <Glyphs id={id} reduced={reduced} />
          {id === "python" && !reduced && <Plane />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
