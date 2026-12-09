"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, motion, useAnimate, useMotionValue, useReducedMotion, type AnimationPlaybackControlsWithThen, type Variants } from "framer-motion";
import type { MascotMood } from "@/lib/types";
import { Mascot } from "./Mascot";

/**
 * Home-page stage. Kya starts standing on top of the word « KyaCode » and strolls along it.
 * After PERCH_MS she jumps down and plays with the letters: for each one she pulls it out, carries
 * it over her head for a little walk, shows it off, brings it back and puts it in place (sometimes
 * in the wrong slot, then fixed). Then she climbs back on top of the word until the next game.
 * See docs/superpowers/specs/2026-12-09-kya-stage-design.md.
 *
 * Kya is moved by translating her canvas (`x`, `y` motion values); her legs, arms and facing come
 * from the 3D model (`walking`, `facing`, `wander={false}`). Letters stay real text, animated through
 * `useAnimate` on `[data-letter]` spans. Reduced motion: she just stands on the word.
 */

const KYA = 104; // canvas size (px) — ≥ 76 so the 3D model is used
const WALK_SPEED = 115; // px per second, on the ground
const PERCH_SPEED = 55; // px per second, on top of the word (careful steps)
/** The canvas hangs this far below the ground line so Kya's feet (not the canvas edge) touch it. */
const FEET_OFFSET = 10;
/** Time spent on top of the word before jumping down to play (first time and between games). */
const PERCH_MS = 20_000;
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

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

export function KyaStage({ started }: { started: boolean }) {
  const [scope, animateIn] = useAnimate<HTMLDivElement>();
  const word = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const reduced = useReducedMotion();

  const [mood, setMood] = useState<MascotMood>("wave");
  const [walking, setWalking] = useState(false);
  const [facing, setFacing] = useState<-1 | 0 | 1>(0);
  const [speech, setSpeech] = useState<string | undefined>(undefined);

  // Kya starts standing on top of the word, in the middle.
  useLayoutEffect(() => {
    const stage = scope.current;
    const w = word.current;
    if (!stage || !w) return;
    const s = stage.getBoundingClientRect();
    const r = w.getBoundingClientRect();
    x.set(clamp(r.left - s.left + r.width / 2 - KYA / 2, 0, Math.max(0, s.width - KYA)));
    y.set(-(w.offsetHeight - 6));
  }, [scope, x, y]);

  useEffect(() => {
    let alive = true;
    const timers = new Set<number>();
    const running = new Set<{ stop: () => void }>();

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
    /** Runs a motion-value animation, remembering it so the cleanup can stop it. */
    const play = async (controls: AnimationPlaybackControlsWithThen) => {
      running.add(controls);
      await controls;
      running.delete(controls);
      check();
    };

    // ---- Geometry (relative to the stage, measured each time: the layout can change) ----------
    const stageWidth = () => scope.current?.getBoundingClientRect().width ?? 0;
    const maxX = () => Math.max(0, stageWidth() - KYA);
    const wordBox = () => {
      const stage = scope.current?.getBoundingClientRect();
      const w = word.current;
      if (!stage || !w) return { left: 0, right: 0, height: 48 };
      const r = w.getBoundingClientRect();
      return { left: r.left - stage.left, right: r.right - stage.left, height: w.offsetHeight };
    };
    /** Kya's y when she stands on top of the word (feet on the tops of the letters). */
    const perchY = () => -(wordBox().height - 6);
    /** Centre of each letter's slot (the outer span never moves, so it gives the resting place). */
    const slots = () => {
      const stage = scope.current;
      if (!stage) return [];
      const stageLeft = stage.getBoundingClientRect().left;
      return LETTERS.map((_, i) => {
        const el = stage.querySelector<HTMLElement>(`[data-letter="${i}"]`);
        const r = (el?.parentElement ?? el)?.getBoundingClientRect();
        return r ? r.left - stageLeft + r.width / 2 : 0;
      });
    };
    const letter = (i: number) => `[data-letter="${i}"]`;
    // A lifted letter's bottom sits just above Kya's antenna (~3 px under her canvas top).
    const liftHeight = () => -(KYA - FEET_OFFSET + 4);

    // ---- Moves -----------------------------------------------------------------------------
    const walkDuration = (to: number, speed: number) => Math.abs(to - x.get()) / speed;

    async function walkTo(target: number, speed = WALK_SPEED) {
      const to = clamp(target, 0, maxX());
      const duration = walkDuration(to, speed);
      if (duration < 0.02) return;
      setFacing(to > x.get() ? 1 : -1);
      setWalking(true);
      await play(animate(x, to, { duration, ease: "linear" }));
      setWalking(false);
      setFacing(0);
    }

    /** Jump (up onto the word or down from it): an arc in y while x glides to the landing spot. */
    async function hop(toX: number, toY: number) {
      const fromY = y.get();
      const landX = clamp(toX, 0, maxX());
      setFacing(landX > x.get() ? 1 : landX < x.get() ? -1 : 0);
      setMood("celebrate");
      await Promise.all([
        play(animate(x, landX, { duration: 0.7, ease: "easeInOut" })),
        play(animate(y, [fromY, Math.min(fromY, toY) - 42, toY], { duration: 0.7, times: [0, 0.4, 1], ease: "easeInOut" })),
      ]);
      setFacing(0);
      setMood("happy");
      await sleep(250);
    }

    /** Walk somewhere while holding letter `i` overhead: the letter follows her step for step. */
    async function carry(i: number, target: number, slotKyaX: number) {
      const to = clamp(target, 0, maxX());
      const duration = walkDuration(to, WALK_SPEED);
      if (duration < 0.02) return;
      await Promise.all([
        walkTo(to),
        animateIn(letter(i), { x: to - slotKyaX, rotate: [0, -8, 8, -6, 0] }, { duration, ease: "linear" }),
      ]);
      check();
    }

    async function liftLetter(i: number) {
      setMood("lift");
      // squash as she tugs, then it pops out and flies over her head
      await animateIn(
        letter(i),
        { y: [0, 7, liftHeight()], scaleY: [1, 0.72, 1.08], scaleX: [1, 1.18, 0.96] },
        { duration: 0.65, times: [0, 0.3, 1], ease: "easeOut" },
      );
      check();
    }

    async function showOff(i: number) {
      await animateIn(letter(i), { rotate: [0, 360], scaleY: 1, scaleX: 1 }, { duration: 0.65, ease: "easeInOut" });
      check();
      await animateIn(letter(i), { rotate: 0 }, { duration: 0 });
      check();
    }

    async function dropLetter(i: number) {
      setMood("happy");
      await animateIn(letter(i), { y: 0, rotate: 0, scaleX: 1, scaleY: 1 }, { type: "spring", stiffness: 520, damping: 13 });
      check();
    }

    // ---- The letter game --------------------------------------------------------------------
    async function letterGame() {
      const c = slots();
      if (c.length !== LETTERS.length) return;
      const swapAt = Math.random() < SWAP_CHANCE ? Math.floor(Math.random() * (LETTERS.length - 1)) : -1;

      for (let i = 0; i < LETTERS.length; i++) {
        const slotKyaX = c[i] - KYA / 2;
        // said on the way, not while a letter is overhead: the letter would cover the bubble
        if (i === 0) setSpeech("Je vais les emmener faire un tour !");
        await walkTo(slotKyaX);
        if (i === 0) await sleep(700);
        setSpeech(undefined);
        await liftLetter(i);

        // a little walk with the letter: away from the word when there is room, then back
        const span = maxX();
        const away = Math.random() < 0.5 ? -1 : 1;
        let dest = slotKyaX + away * rand(70, 130);
        if (dest < 0 || dest > span) dest = slotKyaX - away * rand(70, 130);
        await carry(i, dest, slotKyaX);
        await showOff(i);

        if (i === swapAt) {
          // she brings it back… to the next slot, while the next letter hops into its place
          const wrongKyaX = c[i + 1] - KYA / 2;
          await Promise.all([
            carry(i, wrongKyaX, slotKyaX),
            animateIn(letter(i + 1), { x: c[i] - c[i + 1], y: [0, -38, 0] }, { duration: 0.6, ease: "easeInOut", delay: 0.4 }),
          ]);
          check();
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

        await carry(i, slotKyaX, slotKyaX);
        await dropLetter(i);
        await sleep(150);
      }

      const box = wordBox();
      await walkTo((box.left + box.right) / 2 - KYA / 2);
      setMood("clap");
      setSpeech("KyaCode ! ✨");
      await sleep(2000);
      setSpeech(undefined);
      setMood("happy");
    }

    // ---- On top of the word: careful little strolls, a gesture now and then ----------------
    async function perch(ms: number) {
      const until = Date.now() + ms;
      while (Date.now() < until) {
        const box = wordBox();
        const minX = box.left - KYA / 2 + 12;
        const maxOnWord = box.right - KYA / 2 - 12;
        if (maxOnWord - minX > 30) {
          await walkTo(rand(minX, maxOnWord), PERCH_SPEED);
        }
        await sleep(rand(1200, 2600));
        if (Math.random() < 0.35 && Date.now() < until - 2500) {
          setMood(PAUSE_GESTURES[(Math.random() * PAUSE_GESTURES.length) | 0]);
          await sleep(1900);
          setMood("happy");
        }
      }
    }

    async function run() {
      await sleep(1700);
      setMood(started ? "happy" : "celebrate");
      await sleep(1600);
      setMood("happy");
      // the greeting above already counts towards the first 20 s on top of the word
      let perchFor = PERCH_MS - 3300;
      for (;;) {
        await perch(perchFor);
        perchFor = PERCH_MS;
        if (document.hidden) continue;
        // jump down beside the word, on the side with more room
        const box = wordBox();
        const leftRoom = box.left;
        const rightRoom = stageWidth() - box.right;
        const downX = rightRoom >= leftRoom ? box.right - KYA / 3 : box.left - (KYA * 2) / 3;
        setSpeech("À moi de jouer !");
        await hop(downX, 0);
        setSpeech(undefined);
        await letterGame();
        // and back up on top of the word
        const after = wordBox();
        await walkTo(after.right - KYA / 3);
        await hop((after.left + after.right) / 2 - KYA / 2, perchY());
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
      running.forEach((c) => c.stop());
    };
  }, [reduced, started, scope, animateIn, x, y]);

  return (
    <div ref={scope} className="relative w-full self-stretch" style={{ height: KYA + 66 }}>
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

      {/* Kya: her canvas is moved along the stage (and up onto the word); feet on the ground line */}
      <motion.div className="absolute left-0 z-10" style={{ x, y, bottom: -FEET_OFFSET }}>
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
