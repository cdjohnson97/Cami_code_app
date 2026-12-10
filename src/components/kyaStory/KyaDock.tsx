"use client";

import { useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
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
/** Kya down at the bottom: her size (scale of her 3D square) and her distance from the left edge. */
export const DOCK_SCALE = 0.62;
export const DOCK_LEFT = 4;
/** Where Kya and her bubble stand, from the bottom of the screen: above the bar, or the keyboard. */
export const dockBottom = (keyboard: number) => (keyboard > 0 ? keyboard + 4 : FOOTER_SPACE - 6);
/** Roughly the dock's own height, for the page's scroll padding. */
export const DOCK_SPACE = 150;

type Props = {
  show: boolean;
  /** what she says right now, and whether it's the narrator (no « Kya » label) */
  text?: string;
  narrator?: boolean;
  lineKey: number;
  /** the line is already fully typed: show it whole */
  typed: boolean;
  /** room left for Kya herself, at the bottom left */
  left: number;
  dark: boolean;
  accent?: string;
  keyboard: number;
  reduced: boolean;
  onTap: () => void;
};

/**
 * On a phone the scene's activity is under Kya, and writing code means scrolling her out of
 * sight. Then Kya herself comes down to the bottom of the screen (KyaStoryPage moves her real 3D
 * self, smaller: she keeps every movement), and this is her speech bubble next to her: the same
 * words, typed the same way. It slides away when she climbs back up.
 */
export function KyaDock({ show, text, narrator, lineKey, typed, left, dark, accent, keyboard, reduced, onTap }: Props) {
  const bottom = dockBottom(keyboard) + 6;
  return (
    // fixed at the very bottom, lifted above the bottom bar or the keyboard (smoothly, when the
    // keyboard opens or closes); inside, the slide in and out
    <motion.div
      className="fixed inset-x-0 bottom-0 z-20 pr-3 pointer-events-none"
      initial={false}
      animate={{ y: -bottom }}
      transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 30 }}
    >
      <AnimatePresence>
        {show && (
          <motion.div
            key="dock"
            className="flex items-end pointer-events-auto"
            style={{ marginLeft: left - 12 }}
            // the bubble opens once Kya has landed next to it, and folds away as she climbs back up
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.6, x: -24 }}
            animate={{ opacity: 1, scale: 1, x: 0, transition: reduced ? { duration: 0.15 } : { delay: 0.35, type: "spring", stiffness: 260, damping: 22 } }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.6, x: -24, transition: { duration: 0.2, ease: "easeIn" } }}
          >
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
