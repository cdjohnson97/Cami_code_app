"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, motion, useAnimate, useMotionValue, useReducedMotion, type Variants } from "framer-motion";
import type { MascotMood } from "@/lib/types";
import { Mascot } from "./Mascot";

/**
 * Home-page stage: Kya walks across the whole width of the hero and, every so often, plays with
 * the letters of « KyaCode » — she pulls each one out, holds it over her head, spins it and puts it
 * back (sometimes swapped by mistake, then fixed). See docs/superpowers/specs/2026-12-09-kya-stage-design.md.
 *
 * Kya is moved by translating her canvas (`x` motion value); her legs, arms and facing come from
 * the 3D model (`walking`, `facing`, `wander={false}`). Letters stay real text, animated through
 * `useAnimate` on `[data-letter]` spans. Reduced motion: no walk, no game.
 */

const KYA = 104; // canvas size (px) — ≥ 76 so the 3D model is used
const WALK_SPEED = 115; // px per second
/** The canvas hangs this far below the ground line so Kya's feet (not the canvas edge) touch it. */
const FEET_OFFSET = 10;
const GAME_EVERY_MS = 25_000;
const SWAP_CHANCE = 0.35;
const LETTERS = ["K", "y", "a", "C", "o", "d", "e"];
const PAUSE_GESTURES: MascotMood[] = ["clap", "wave", "crossed", "wink"];

const wordVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.09, delayChildren: 0.5 } },
};
const letterPop: Variants = {
  hidden: { opacity: 0, y: 22, scale: 0.4, rotate: -12 },
  show: { opacity: 1, y: 0, scale: 1, rotate: 0, transition: { type: "spring", stiffness: 460, damping: 13 } },
};

/** Thrown to unwind the choreography when the stage unmounts. */
const CANCELLED = Symbol("cancelled");

export function KyaStage({ started }: { started: boolean }) {
  const [scope, animateIn] = useAnimate<HTMLDivElement>();
  const word = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const reduced = useReducedMotion();

  const [mood, setMood] = useState<MascotMood>("wave");
  const [walking, setWalking] = useState(false);
  const [facing, setFacing] = useState<-1 | 0 | 1>(0);
  const [speech, setSpeech] = useState<string | undefined>(undefined);

  // Kya starts just left of the word (or at the left edge when the screen is too narrow).
  useLayoutEffect(() => {
    const stage = scope.current;
    const w = word.current;
    if (!stage || !w) return;
    const left = w.getBoundingClientRect().left - stage.getBoundingClientRect().left;
    x.set(Math.max(0, left - KYA + 14));
  }, [scope, x]);

  useEffect(() => {
    let alive = true;
    const timers = new Set<number>();
    let walkControls: { stop: () => void } | null = null;

    const check = () => {
      if (!alive) throw CANCELLED;
    };
    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        const id = window.setTimeout(() => {
          timers.delete(id);
          resolve();
        }, ms);
        timers.add(id);
      }).then(check);

    const stageWidth = () => scope.current?.getBoundingClientRect().width ?? 0;
    const maxX = () => Math.max(0, stageWidth() - KYA);
    /** Centre of each letter's slot, relative to the stage (layout position, ignoring transforms). */
    const slots = () => {
      const stage = scope.current;
      if (!stage) return [];
      const stageLeft = stage.getBoundingClientRect().left;
      return LETTERS.map((_, i) => {
        const el = stage.querySelector<HTMLElement>(`[data-letter="${i}"]`);
        if (!el) return 0;
        // the outer span is never moved by the game, so it gives the slot's resting place
        const r = (el.parentElement ?? el).getBoundingClientRect();
        return r.left - stageLeft + r.width / 2;
      });
    };
    const letter = (i: number) => `[data-letter="${i}"]`;
    // The letter's bottom rises from the ground to just above Kya's antenna: her canvas starts
    // FEET_OFFSET below the ground and the antenna tip is ~3 px under the canvas top.
    const liftHeight = () => -(KYA - FEET_OFFSET + 4);

    async function walkTo(target: number) {
      const to = Math.min(Math.max(0, target), maxX());
      const distance = Math.abs(to - x.get());
      if (distance < 2) return;
      setFacing(to > x.get() ? 1 : -1);
      setWalking(true);
      const controls = animate(x, to, { duration: distance / WALK_SPEED, ease: "linear" });
      walkControls = controls;
      await controls;
      check();
      setWalking(false);
      setFacing(0);
    }

    async function liftLetter(i: number, up: number) {
      setMood("lift");
      // squash as she tugs, then it pops out and flies over her head
      await animateIn(letter(i), { y: [0, 7, up], scaleY: [1, 0.72, 1.08], scaleX: [1, 1.18, 0.96] }, { duration: 0.65, times: [0, 0.3, 1], ease: "easeOut" });
      check();
      await animateIn(letter(i), { rotate: [0, 360], scaleY: 1, scaleX: 1 }, { duration: 0.7, ease: "easeInOut" });
      check();
    }

    async function dropLetter(i: number) {
      await animateIn(letter(i), { y: 0 }, { type: "spring", stiffness: 520, damping: 13 });
      check();
      await animateIn(letter(i), { rotate: 0 }, { duration: 0 });
      check();
    }

    async function letterGame() {
      const c = slots();
      if (c.length !== LETTERS.length) return;
      const up = liftHeight();
      const swapAt = Math.random() < SWAP_CHANCE ? Math.floor(Math.random() * (LETTERS.length - 1)) : -1;
      setSpeech("On joue avec les lettres ?");
      await sleep(1300);
      setSpeech(undefined);

      for (let i = 0; i < LETTERS.length; i++) {
        await walkTo(c[i] - KYA / 2);
        await liftLetter(i, up);

        if (i === swapAt) {
          // carry letter i over to the next slot while the next letter hops into its place
          const duration = Math.abs(c[i + 1] - c[i]) / WALK_SPEED + 0.15;
          await Promise.all([
            walkTo(c[i + 1] - KYA / 2),
            animateIn(letter(i), { x: c[i + 1] - c[i] }, { duration, ease: "linear" }),
            animateIn(letter(i + 1), { x: c[i] - c[i + 1], y: [0, -38, 0] }, { duration: Math.max(duration, 0.5), ease: "easeInOut" }),
          ]);
          check();
          setMood("happy");
          await dropLetter(i);
          const oops = [...LETTERS];
          [oops[i], oops[i + 1]] = [oops[i + 1], oops[i]];
          setMood("curious");
          setSpeech(`Hmm… « ${oops.join("")} » ?`);
          await sleep(1600);
          setSpeech("Oups ! 😅");
          setMood("wink");
          await Promise.all([
            animateIn(letter(i), { x: 0, y: [0, -38, 0] }, { duration: 0.6, ease: "easeInOut" }),
            animateIn(letter(i + 1), { x: 0, y: [0, -38, 0] }, { duration: 0.6, ease: "easeInOut" }),
          ]);
          check();
          await sleep(500);
          setSpeech(undefined);
          setMood("happy");
          i++; // the next letter has had its turn already
          continue;
        }

        setMood("happy");
        await dropLetter(i);
        await sleep(160);
      }

      await walkTo((c[0] + c[LETTERS.length - 1]) / 2 - KYA / 2);
      setMood("clap");
      setSpeech("KyaCode ! ✨");
      await sleep(2000);
      setSpeech(undefined);
      setMood("happy");
    }

    async function run() {
      await sleep(1700);
      setMood(started ? "happy" : "celebrate");
      await sleep(1600);
      setMood("happy");
      let nextGame = Date.now() + 4000;
      for (;;) {
        if (Date.now() >= nextGame && !document.hidden) {
          await letterGame();
          nextGame = Date.now() + GAME_EVERY_MS;
          continue;
        }
        // stroll somewhere else on the stage, at least a few steps away
        const span = maxX();
        let target = Math.random() * span;
        if (Math.abs(target - x.get()) < Math.min(140, span / 3)) target = x.get() > span / 2 ? target / 3 : span - target / 3;
        await walkTo(target);
        await sleep(900 + Math.random() * 1400);
        if (Math.random() < 0.4) {
          setMood(PAUSE_GESTURES[(Math.random() * PAUSE_GESTURES.length) | 0]);
          await sleep(1900);
          setMood("happy");
        }
        await sleep(600 + Math.random() * 1600);
      }
    }

    if (!reduced) {
      run().catch((err) => {
        if (err !== CANCELLED) throw err;
      });
    }
    return () => {
      alive = false;
      timers.forEach((id) => window.clearTimeout(id));
      walkControls?.stop();
    };
  }, [reduced, started, scope, animateIn, x]);

  return (
    <div ref={scope} className="relative w-full self-stretch" style={{ height: KYA + 62 }}>
      {/* the word stands on the ground, in the middle of the stage */}
      <div className="absolute inset-x-0 bottom-0 flex justify-center pointer-events-none">
        <motion.div
          ref={word}
          initial="hidden"
          animate="show"
          variants={wordVariants}
          role="img"
          aria-label="KyaCode"
          className="font-display text-[40px] sm:text-[54px] font-bold tracking-tight leading-none flex items-end"
        >
          {LETTERS.map((ch, i) => (
            <motion.span key={i} variants={letterPop} className="inline-block" aria-hidden="true">
              <span
                data-letter={i}
                className="inline-block will-change-transform"
                style={i >= 3 ? { color: "var(--accent)" } : undefined}
              >
                {ch}
              </span>
            </motion.span>
          ))}
        </motion.div>
      </div>

      {/* Kya: her canvas is moved along the stage; feet on the ground line */}
      <motion.div className="absolute left-0 z-10" style={{ x, bottom: -FEET_OFFSET }}>
        <Mascot
          mood={reduced ? "wave" : mood}
          size={KYA}
          variant="3d"
          walking={walking}
          facing={facing}
          wander={false}
          speechBubble={speech}
        />
      </motion.div>
    </div>
  );
}
