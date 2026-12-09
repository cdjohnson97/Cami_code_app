"use client";

import { motion, type TargetAndTransition, type Transition } from "framer-motion";

/**
 * A small full-body robot (Kya's friends, the reader's own AI): head with a visor, antenna, body,
 * arms and legs that move. Plain SVG + Framer Motion, so a whole troupe costs nothing next to the
 * one 3D Kya. Every robot in the same `mode` moves on the same beat, so they dance together.
 */

export type BotMode = "idle" | "walk" | "dance" | "wave" | "clap" | "sleep";

const BODY = "#1E74B8";
const SHADE = "#14598F";
const PUPIL = "#0B2A44";

type Limb = { animate: TargetAndTransition; transition: Transition };

const loop = (duration: number, ease: Transition["ease"] = "easeInOut"): Transition => ({ duration, repeat: Infinity, ease });

/** Rotation (deg) of each limb around its top, and the body's bob, for each mode. */
function pose(mode: BotMode, reduced: boolean) {
  const still = (deg: number): Limb => ({ animate: { rotate: deg }, transition: { duration: 0.3 } });
  if (reduced) {
    const up = mode === "dance" ? 140 : mode === "wave" ? 0 : 8;
    return {
      armL: still(mode === "dance" ? up : 8),
      armR: still(mode === "dance" ? -up : mode === "wave" ? -150 : -8),
      legL: still(0),
      legR: still(0),
      body: { animate: { y: 0, rotate: 0 }, transition: { duration: 0.3 } } as Limb,
      head: still(mode === "sleep" ? 12 : 0),
    };
  }
  switch (mode) {
    case "walk":
      return {
        armL: { animate: { rotate: [-28, 28, -28] }, transition: loop(0.56, "linear") },
        armR: { animate: { rotate: [28, -28, 28] }, transition: loop(0.56, "linear") },
        legL: { animate: { rotate: [26, -26, 26] }, transition: loop(0.56, "linear") },
        legR: { animate: { rotate: [-26, 26, -26] }, transition: loop(0.56, "linear") },
        body: { animate: { y: [0, -2.5, 0, -2.5, 0], rotate: 0 }, transition: loop(0.56, "linear") },
        head: { animate: { rotate: [-3, 3, -3] }, transition: loop(0.56) },
      };
    case "dance":
      return {
        armL: { animate: { rotate: [150, 105, 150] }, transition: loop(0.6) },
        armR: { animate: { rotate: [-105, -150, -105] }, transition: loop(0.6) },
        legL: { animate: { rotate: [0, 14, 0] }, transition: loop(0.6) },
        legR: { animate: { rotate: [0, -14, 0] }, transition: loop(0.6) },
        body: { animate: { y: [0, -7, 0], rotate: [-7, 7, -7] }, transition: { y: loop(0.6), rotate: loop(1.2) } },
        head: { animate: { rotate: [8, -8, 8] }, transition: loop(1.2) },
      };
    case "wave":
      return {
        armL: still(10),
        armR: { animate: { rotate: [-150, -115, -150] }, transition: loop(0.5) },
        legL: still(0),
        legR: still(0),
        body: { animate: { y: [0, -1.5, 0], rotate: 0 }, transition: loop(1) },
        head: { animate: { rotate: [-6, 6, -6] }, transition: loop(1) },
      };
    case "clap":
      // both hands meet in front of the chest
      return {
        armL: { animate: { rotate: [-20, -62, -20] }, transition: loop(0.34) },
        armR: { animate: { rotate: [20, 62, 20] }, transition: loop(0.34) },
        legL: still(0),
        legR: still(0),
        body: { animate: { y: [0, -1.5, 0], rotate: 0 }, transition: loop(0.34) },
        head: { animate: { rotate: [-4, 4, -4] }, transition: loop(0.68) },
      };
    case "sleep":
      return {
        armL: still(4),
        armR: still(-4),
        legL: still(0),
        legR: still(0),
        body: { animate: { y: [0, 1.2, 0], rotate: 0 }, transition: loop(2.6) },
        head: still(14),
      };
    default:
      return {
        armL: { animate: { rotate: [10, 4, 10] }, transition: loop(2.2) },
        armR: { animate: { rotate: [-10, -4, -10] }, transition: loop(2.2) },
        legL: still(0),
        legR: still(0),
        body: { animate: { y: [0, -1, 0], rotate: 0 }, transition: loop(2.2) },
        head: { animate: { rotate: [-2, 2, -2] }, transition: loop(3.4) },
      };
  }
}

export function MiniBot({
  hue = 0,
  size = 44,
  mode = "idle",
  facing = 0,
  reduced = false,
  dim = false,
}: {
  /** hue-rotate() offset from Kya's blue. */
  hue?: number;
  /** Width in px (height is 4/3 of it). */
  size?: number;
  mode?: BotMode;
  /** Mirrors the robot to walk left (-1) or right (1). */
  facing?: -1 | 0 | 1;
  reduced?: boolean;
  /** Greyed out (not born yet). */
  dim?: boolean;
}) {
  const p = pose(mode, reduced);
  const asleep = mode === "sleep";
  const top = { originX: 0.5, originY: 0 } as const;
  return (
    <motion.svg
      viewBox="0 0 60 80"
      width={size}
      height={(size * 80) / 60}
      aria-hidden="true"
      animate={{ scaleX: facing < 0 ? -1 : 1 }}
      transition={{ duration: 0.2 }}
      style={{ filter: `hue-rotate(${hue}deg)${dim ? " grayscale(0.85) opacity(0.6)" : ""}`, overflow: "visible" }}
    >
      {/* ground shadow */}
      <ellipse cx="30" cy="77" rx="15" ry="2.6" fill="rgba(0,0,0,0.16)" />
      {/* legs (behind the body) */}
      <motion.g style={top} animate={p.legL.animate} transition={p.legL.transition}>
        <rect x="21.5" y="58" width="7" height="16" rx="3.2" fill={SHADE} />
      </motion.g>
      <motion.g style={top} animate={p.legR.animate} transition={p.legR.transition}>
        <rect x="31.5" y="58" width="7" height="16" rx="3.2" fill={SHADE} />
      </motion.g>
      <motion.g animate={p.body.animate} transition={p.body.transition}>
        {/* arms */}
        <motion.g style={top} animate={p.armL.animate} transition={p.armL.transition}>
          <rect x="12" y="44" width="6.5" height="15" rx="3.2" fill={BODY} />
          <circle cx="15.25" cy="59" r="3.4" fill="#F4F8FC" />
        </motion.g>
        <motion.g style={top} animate={p.armR.animate} transition={p.armR.transition}>
          <rect x="41.5" y="44" width="6.5" height="15" rx="3.2" fill={BODY} />
          <circle cx="44.75" cy="59" r="3.4" fill="#F4F8FC" />
        </motion.g>
        {/* body */}
        <rect x="18" y="42" width="24" height="19" rx="8" fill={BODY} />
        <circle cx="30" cy="51" r="2.8" fill="#9FE0FF" />
        {/* head, antenna */}
        <motion.g style={{ originX: 0.5, originY: 1 }} animate={p.head.animate} transition={p.head.transition}>
          <line x1="30" y1="12" x2="30" y2="4" stroke={SHADE} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="30" cy="4" r="3.2" fill={asleep ? "#8AA4BC" : "#FFD86B"} />
          <rect x="9" y="11" width="42" height="31" rx="13" fill={BODY} />
          <rect x="14" y="17.5" width="32" height="18" rx="8.5" fill="#F4F8FC" />
          {asleep ? (
            <>
              <path d="M 20 27 Q 23.5 29.5 27 27" stroke={PUPIL} strokeWidth="2" fill="none" strokeLinecap="round" />
              <path d="M 33 27 Q 36.5 29.5 40 27" stroke={PUPIL} strokeWidth="2" fill="none" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="23.5" cy="26" r="3.3" fill={PUPIL} />
              <circle cx="36.5" cy="26" r="3.3" fill={PUPIL} />
              <circle cx="24.6" cy="24.9" r="1" fill="#fff" />
              <circle cx="37.6" cy="24.9" r="1" fill="#fff" />
            </>
          )}
          <path d={mode === "dance" || mode === "wave" || mode === "clap" ? "M 25.5 31 Q 30 35 34.5 31" : "M 26.5 31.5 Q 30 33.5 33.5 31.5"} stroke={PUPIL} strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </motion.g>
      </motion.g>
    </motion.svg>
  );
}
