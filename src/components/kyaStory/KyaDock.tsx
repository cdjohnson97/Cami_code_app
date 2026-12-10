"use client";

import { useEffect, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useAnimate } from "framer-motion";
import type { MascotMood } from "@/lib/types";
import { Mascot } from "../Mascot";
import { Typewriter } from "./Typewriter";

/**
 * Height of the on-screen keyboard (or anything else covering the bottom of the page), from the
 * visual viewport. With the keyboard open, `position: fixed; bottom: 0` stays at the bottom of the
 * *layout* viewport, i.e. behind the keyboard: the dock adds this much to stay above it.
 */
const subscribeViewport = (cb: () => void) => {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  vv.addEventListener("resize", cb);
  vv.addEventListener("scroll", cb);
  return () => {
    vv.removeEventListener("resize", cb);
    vv.removeEventListener("scroll", cb);
  };
};
const keyboardInset = () => {
  const vv = window.visualViewport;
  if (!vv) return 0;
  const inset = Math.round(window.innerHeight - vv.height - vv.offsetTop);
  return inset > 60 ? inset : 0; // ignore the address bar coming and going
};
export const useKeyboardInset = () => useSyncExternalStore(subscribeViewport, keyboardInset, () => 0);

/** Height kept free for the story's bottom bar (« ← » / « Suivant → »). */
export const FOOTER_SPACE = 76;
/** Roughly the dock's own height, for the page's scroll padding. */
export const DOCK_SPACE = 150;

type Props = {
  show: boolean;
  mood: MascotMood;
  /** what she says right now, and whether it's the narrator (no « Kya » label) */
  text?: string;
  narrator?: boolean;
  lineKey: number;
  /** the line is already fully typed: show it whole */
  typed: boolean;
  /** what her program shows (AFFICHER), above her head */
  shout?: { text: string; key: number } | null;
  /** bumped each time the big Kya jumps: the little one jumps with her */
  hopTick: number;
  facing: -1 | 0 | 1;
  dark: boolean;
  accent?: string;
  keyboard: number;
  reduced: boolean;
  onTap: () => void;
};

/**
 * On a phone the scene's activity is under Kya, and writing code means scrolling her out of
 * sight. Then a small Kya slides up from the bottom, next to the reader, and keeps talking: same
 * words, same mood, what her program shows, and her jumps. She slides back down when the big Kya
 * is in view again. Above the keyboard when it's open. Only her SVG version: one 3D canvas per page.
 */
export function KyaDock({ show, mood, text, narrator, lineKey, typed, shout, hopTick, facing, dark, accent, keyboard, reduced, onTap }: Props) {
  const bottom = keyboard > 0 ? keyboard + 8 : FOOTER_SPACE;
  return (
    // fixed at the very bottom, lifted above the bottom bar or the keyboard (smoothly, when the
    // keyboard opens or closes); inside, the slide in and out
    <motion.div
      className="fixed inset-x-0 bottom-0 z-20 px-3 pointer-events-none"
      initial={false}
      animate={{ y: -bottom }}
      transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 30 }}
    >
      <AnimatePresence>
        {show && (
          <motion.div
            key="dock"
            className="mx-auto flex max-w-[520px] items-end gap-1.5 pointer-events-auto"
            initial={reduced ? { opacity: 0 } : { y: 170 + bottom, opacity: 0 }}
            animate={{ y: 0, opacity: 1, transition: reduced ? { duration: 0.15 } : { type: "spring", stiffness: 210, damping: 24 } }}
            exit={reduced ? { opacity: 0 } : { y: 170 + bottom, opacity: 0, transition: { duration: 0.32, ease: "easeIn" } }}
          >
            <DockKya mood={mood} shout={shout} hopTick={hopTick} facing={facing} reduced={reduced} />
            <button
              type="button"
              onClick={onTap}
              aria-hidden="true"
              tabIndex={-1}
              className="relative mb-2 min-h-[64px] flex-1 rounded-2xl px-3.5 py-2.5 text-left"
              style={
                dark
                  ? { background: "rgba(10,34,56,0.92)", border: "1px solid rgba(234,243,252,0.22)", color: "#EAF3FC", boxShadow: "0 10px 30px rgba(0,0,0,0.35)" }
                  : { background: "var(--paper)", border: "1px solid var(--line)", color: "var(--ink)", boxShadow: "var(--shadow-lg)" }
              }
            >
              {/* the bubble's tail, pointing at the little Kya */}
              <span
                className="absolute bottom-5 -left-[7px] h-3 w-3 rotate-45"
                style={
                  dark
                    ? { background: "rgba(10,34,56,0.92)", borderLeft: "1px solid rgba(234,243,252,0.22)", borderBottom: "1px solid rgba(234,243,252,0.22)" }
                    : { background: "var(--paper)", borderLeft: "1px solid var(--line)", borderBottom: "1px solid var(--line)" }
                }
              />
              {!narrator && (
                <span className="block text-[10.5px] font-bold uppercase tracking-wide" style={{ color: dark ? "#7CC4F2" : (accent ?? "var(--accent)") }}>
                  Kya
                </span>
              )}
              <span className={`block max-h-[5.6em] overflow-y-auto font-display leading-snug ${narrator ? "italic" : ""} text-[15.5px]`}>
                {text && <Typewriter key={lineKey} text={text} instant={typed || reduced} onDone={() => {}} />}
              </span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function DockKya({ mood, shout, hopTick, facing, reduced }: Pick<Props, "mood" | "shout" | "hopTick" | "facing" | "reduced">) {
  const [scope, animate] = useAnimate<HTMLDivElement>();
  // jump with the big Kya
  useEffect(() => {
    if (!hopTick || reduced || !scope.current) return;
    animate(scope.current, { y: [0, -22, 0], scaleY: [1, 1.06, 1] }, { duration: 0.46, ease: "easeOut" });
  }, [hopTick, reduced, animate, scope]);
  return (
    <div className="relative shrink-0">
      <AnimatePresence>
        {shout && (
          <motion.span
            key={shout.key}
            initial={{ opacity: 0, y: 8, scale: 0.7 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            className="absolute bottom-full left-0 mb-1 whitespace-nowrap rounded-lg px-2 py-0.5 font-mono text-[13px] font-bold"
            style={{ background: "var(--editor-bg)", color: "var(--editor-str)", boxShadow: "var(--shadow-lg)" }}
          >
            {shout.text}
          </motion.span>
        )}
      </AnimatePresence>
      <div ref={scope}>
        <motion.div animate={{ scaleX: facing === -1 ? -1 : 1 }} transition={{ duration: 0.25 }}>
          <Mascot mood={mood} size={78} variant="2d" interactive={false} wander={false} />
        </motion.div>
      </div>
    </div>
  );
}
