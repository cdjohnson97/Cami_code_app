"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { animate, motion, useAnimate, useMotionValue, useReducedMotion, type AnimationPlaybackControlsWithThen, type Variants } from "framer-motion";
import type { MascotMood } from "@/lib/types";
import { Mascot } from "./Mascot";
import { useAppStore } from "@/store/useAppStore";

/**
 * Home-page stage (see docs/superpowers/specs/2026-12-10-kya-cache-cache-design.md).
 *
 * 1. Intro, once per visit: a little terminal stands where the word will be; Kya types
 *    `print("KyaCode")`, presses Enter, and each printed letter flies to its place in the big word.
 *    Then she climbs on top of the word (later visits: she starts there).
 * 2. She strolls along the letters for a while, a gesture now and then.
 * 3. Hide-and-seek: Kya jumps behind the word and peeks out (antenna, then eyes) behind a tall
 *    letter, or turns the « o » of « Code » into her face. Touching the letter she is behind finds
 *    her; after SEEK_MS she comes out on her own. Then she climbs back on the word: back to 2.
 *
 * Kya is moved by translating her canvas (`x`, `y` motion values). "Behind the word" is a clip-path
 * on her layer, cut at the top of the capitals while she hides. Letters stay real text, animated
 * through `useAnimate` on `[data-letter]` spans. Reduced motion: no intro, no game, nothing moves.
 */

const KYA = 104; // canvas size (px) — ≥ 76 so the 3D model is used
const WALK_SPEED = 115; // px per second, on the ground
const PERCH_SPEED = 55; // px per second, on top of the word (careful steps)
/** The canvas hangs this far below the ground line so Kya's feet (not the canvas edge) touch it. */
const FEET_OFFSET = 10;
const LETTERS = ["K", "y", "a", "C", "o", "d", "e"];
/** Tall letters she can peek over (K, C, d) and the « o » she can turn into her face. */
const HIDE_SPOTS = [0, 3, 5];
const O_INDEX = 4;
const CODE = 'print("KyaCode")';
const INTRO_KEY = "cami_home_intro_shown";
/** Stroll on the letters before the first game, then between two games. */
const FIRST_PERCH_MS = 8_000;
const PERCH_MS = 15_000;
const SEEK_MS = 15_000;
/** A tap on the letter she has just left still finds her during this time. */
const GRACE_MS = 600;
/** From the top of the word's line box down to the top of its capitals, in em (Fraunces). */
const CAP_TOP = 0.2;
/** How much of her canvas shows above the cut while she peeks: antenna only, then her eyes. */
const PEEK_ANTENNA = 20;
const PEEK_EYES = 52;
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
const pick = <T,>(list: T[]) => list[(Math.random() * list.length) | 0];

/** Colour of each character of `print("KyaCode")`, like the code editor. */
function codeColor(i: number) {
  if (i < 5) return "var(--editor-kw)";
  if (i >= 6 && i <= 14) return "var(--editor-str)";
  return "var(--editor-ink)";
}

/** Kya's face, drawn in place of the « o » while she hides in it (one eye winks). */
function KyaFace() {
  return (
    <svg viewBox="0 0 40 40" className="inline-block align-baseline" style={{ width: "0.6em", height: "0.6em" }} aria-hidden="true">
      <rect x="2" y="3" width="36" height="34" rx="12" fill="var(--accent)" />
      <rect x="7" y="9" width="26" height="21" rx="8" fill="#FFFFFF" />
      <circle cx="15" cy="18" r="3.4" fill="#0B2540" />
      <path d="M 22 18.5 Q 25.5 15.5 29 18.5" fill="none" stroke="#0B2540" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M 15.5 24 Q 20 27.5 24.5 24" fill="none" stroke="#0B2540" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function readIntroShown() {
  try {
    return sessionStorage.getItem(INTRO_KEY) === "1";
  } catch {
    return true;
  }
}

export function KyaStage({ started }: { started: boolean }) {
  const [scope, animateIn] = useAnimate<HTMLDivElement>();
  const word = useRef<HTMLDivElement>(null);
  const term = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const reduced = useReducedMotion();
  // decided once: the intro plays on the first visit of the home page in this browser session
  const [playIntro] = useState(() => !readIntroShown() && !reduced);
  // the welcome dialog (WelcomeKya) covers the page: wait until it is closed to start the show
  const waiting = !useAppStore((s) => s.nameAsked);

  const [mood, setMood] = useState<MascotMood>(playIntro ? "coding" : "wave");
  const [walking, setWalking] = useState(false);
  const [facing, setFacing] = useState<-1 | 0 | 1>(0);
  const [speech, setSpeech] = useState<string | undefined>(undefined);
  // terminal: how many characters are typed, whether the output is shown / has flown away
  const [typed, setTyped] = useState(0);
  const [printed, setPrinted] = useState(false);
  const [outFlown, setOutFlown] = useState(false);
  const [termGone, setTermGone] = useState(!playIntro);
  // hide-and-seek
  const [clip, setClip] = useState<number | null>(null); // px from the stage bottom, or no cut
  const [seeking, setSeeking] = useState(false);
  const [oFace, setOFace] = useState(false);
  const [miss, setMiss] = useState<{ i: number; key: number } | null>(null);
  const spotRef = useRef(-1);
  /** The hiding place she just left still counts for a moment: the player tapped what they saw. */
  const leftSpot = useRef({ i: -1, until: 0 });
  const seekingRef = useRef(false);
  const foundRef = useRef(false);
  /** Pending sleeps; finding Kya resolves them all at once so she reacts at once. */
  const wakers = useRef(new Set<() => void>());

  // Kya's starting place: beside the terminal for the intro, beside the word otherwise.
  useLayoutEffect(() => {
    const stage = scope.current;
    const w = word.current;
    if (!stage || !w) return;
    const s = stage.getBoundingClientRect();
    const t = term.current?.getBoundingClientRect();
    const r = w.getBoundingClientRect();
    const start = t ? t.left - s.left - KYA + 6 : r.left - s.left + r.width / 2 - KYA / 2;
    x.set(clamp(start, 0, Math.max(0, s.width - KYA)));
    y.set(t ? 0 : -(w.offsetHeight - 6));
  }, [scope, x, y]);

  useEffect(() => {
    let alive = true;
    const timers = new Set<number>();
    const running = new Set<{ stop: () => void }>();
    const pending = wakers.current;

    const check = () => {
      if (!alive) throw CANCELLED;
    };
    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        const done = () => {
          window.clearTimeout(id);
          timers.delete(id);
          pending.delete(done);
          resolve();
        };
        const id = window.setTimeout(done, ms);
        timers.add(id);
        pending.add(done);
      }).then(check);
    /** Runs a motion-value animation, remembering it so the cleanup can stop it. */
    const play = async (controls: AnimationPlaybackControlsWithThen) => {
      running.add(controls);
      await controls;
      running.delete(controls);
      check();
    };
    const found = () => foundRef.current;

    // ---- Geometry (relative to the stage, measured each time: the layout can change) ----------
    const stageRect = () => scope.current?.getBoundingClientRect();
    const maxX = () => Math.max(0, (stageRect()?.width ?? 0) - KYA);
    const wordBox = () => {
      const s = stageRect();
      const w = word.current;
      if (!s || !w) return { left: 0, right: 0, height: 48, font: 48 };
      const r = w.getBoundingClientRect();
      return { left: r.left - s.left, right: r.right - s.left, height: w.offsetHeight, font: parseFloat(getComputedStyle(w).fontSize) || 48 };
    };
    /** Height of the cut above the ground: the top of the capitals. */
    const cutHeight = () => {
      const b = wordBox();
      return b.height - CAP_TOP * b.font;
    };
    /** Kya's y so that `shown` px of her canvas stick out above the cut (negative: under it). */
    const peekY = (shown: number) => KYA - FEET_OFFSET - cutHeight() - shown;
    const hiddenY = () => peekY(-18);
    /** Kya's y when she stands on top of the word (feet on the tops of the letters). */
    const perchY = () => -(wordBox().height - 6);
    /** Feet above the cut, at the top of a jump over the word. */
    const apexY = () => -cutHeight() - 28;
    /** Centre of letter i's slot (the outer span never moves). */
    const slotCenter = (i: number) => {
      const s = stageRect();
      const el = scope.current?.querySelector<HTMLElement>(`[data-letter="${i}"]`);
      const r = (el?.parentElement ?? el)?.getBoundingClientRect();
      return s && r ? r.left - s.left + r.width / 2 : 0;
    };
    const kyaXAt = (i: number) => clamp(slotCenter(i) - KYA / 2, 0, maxX());
    /** Resting place beside the word, on the side with more room. */
    const restX = () => {
      const b = wordBox();
      const width = stageRect()?.width ?? 0;
      return clamp(width - b.right >= b.left ? b.right - 12 : b.left - KYA + 12, 0, maxX());
    };
    const letter = (i: number) => `[data-letter="${i}"]`;

    // ---- Moves -----------------------------------------------------------------------------
    async function walkTo(target: number, speed = WALK_SPEED) {
      const to = clamp(target, 0, maxX());
      const duration = Math.abs(to - x.get()) / speed;
      if (duration < 0.02) return;
      setFacing(to > x.get() ? 1 : -1);
      setWalking(true);
      await play(animate(x, to, { duration, ease: "linear" }));
      setWalking(false);
      setFacing(0);
    }

    /** Jump (onto the word, or down from it): an arc in y while x glides to the landing spot. */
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
    const climbOnWord = () => {
      const b = wordBox();
      return hop((b.left + b.right) / 2 - KYA / 2, perchY());
    };

    /** On top of the word: careful little strolls along the letters, a gesture now and then. */
    async function perch(ms: number) {
      // Mishka may come by and chat with Kya while she strolls (MishkaCameo watches this)
      scope.current?.setAttribute("data-kya-phase", "perch");
      const until = Date.now() + ms;
      while (Date.now() < until) {
        const b = wordBox();
        const minX = b.left - KYA / 2 + 12;
        const maxOnWord = b.right - KYA / 2 - 12;
        if (maxOnWord - minX > 30) await walkTo(rand(minX, maxOnWord), PERCH_SPEED);
        await sleep(rand(900, 2200));
        if (Math.random() < 0.35 && Date.now() < until - 2500) {
          setMood(pick(PAUSE_GESTURES));
          await sleep(1900);
          setMood("happy");
        }
      }
      scope.current?.setAttribute("data-kya-phase", "game");
    }

    // ---- 1. Intro: Kya types print("KyaCode") and the letters fly into the word -------------
    async function intro() {
      await sleep(900);
      try {
        sessionStorage.setItem(INTRO_KEY, "1");
      } catch {
        /* private mode: the intro will simply play again */
      }
      for (let k = 1; k <= CODE.length; k++) {
        setTyped(k);
        await sleep(k === 6 || k === 7 ? 130 : 70);
      }
      await sleep(450);
      // Enter: a little hop, and the output appears
      setMood("idea");
      await play(animate(y, [0, -16, 0], { duration: 0.4, ease: "easeOut" }));
      setPrinted(true);
      await sleep(550);

      // each printed character becomes the big letter, which then flies to its place
      const out = term.current;
      const stage = scope.current;
      if (out && stage) {
        const flights = LETTERS.map((_, i) => {
          const from = out.querySelector<HTMLElement>(`[data-out="${i}"]`)?.getBoundingClientRect();
          const el = stage.querySelector<HTMLElement>(letter(i));
          const to = (el?.parentElement ?? el)?.getBoundingClientRect();
          if (!from || !to) return null;
          return {
            dx: from.left + from.width / 2 - (to.left + to.width / 2),
            dy: from.top + from.height / 2 - (to.top + to.height / 2),
            scale: Math.min(1, from.height / to.height),
          };
        });
        await Promise.all(
          flights.map((f, i) => (f ? animateIn(letter(i), { x: f.dx, y: f.dy, scale: f.scale, opacity: 1 }, { duration: 0 }) : null)),
        );
        check();
        setOutFlown(true);
        setMood("celebrate");
        await Promise.all(
          LETTERS.map((_, i) =>
            animateIn(letter(i), { x: 0, y: 0, scale: 1, opacity: 1, rotate: [0, -14, 0] }, { duration: 0.6, delay: i * 0.09, ease: "easeOut" }),
          ),
        );
        check();
      }
      setTermGone(true);
      await sleep(350);
      await climbOnWord();
      setMood("wave");
      setSpeech("KyaCode ! ✨");
      await sleep(2000);
      setSpeech(undefined);
      setMood("happy");
    }

    // ---- 2. Hide-and-seek -------------------------------------------------------------------
    /** Jump over the word and sink behind it, at letter i. */
    async function dive(i: number) {
      const to = kyaXAt(i);
      setFacing(to > x.get() ? 1 : to < x.get() ? -1 : 0);
      setMood("celebrate");
      await Promise.all([
        play(animate(x, to, { duration: 0.85, ease: "easeInOut" })),
        (async () => {
          await play(animate(y, apexY(), { duration: 0.42, ease: "easeOut" }));
          setClip(cutHeight());
          await play(animate(y, hiddenY(), { duration: 0.43, ease: "easeIn" }));
        })(),
      ]);
      setFacing(0);
      setMood("happy");
    }

    /** From her hiding place, jump up out of the word and land beside it. */
    async function popOut() {
      setMood("celebrate");
      await play(animate(y, apexY(), { duration: 0.4, ease: "easeOut" }));
      setClip(null);
      const to = restX();
      setFacing(to > x.get() ? 1 : to < x.get() ? -1 : 0);
      await Promise.all([play(animate(x, to, { duration: 0.6, ease: "easeInOut" })), play(animate(y, 0, { duration: 0.6, ease: "easeIn" }))]);
      setFacing(0);
    }

    /** Antenna first, then her eyes, then back down. Stops as soon as she is found. */
    async function peek() {
      await play(animate(y, peekY(PEEK_ANTENNA), { duration: 0.35, ease: "easeOut" }));
      if (found()) return;
      await sleep(rand(500, 850));
      if (found()) return;
      setMood(Math.random() < 0.4 ? "wink" : "curious");
      await play(animate(y, peekY(PEEK_EYES), { duration: 0.3, ease: "easeOut" }));
      if (found()) return;
      await sleep(rand(800, 1200));
      if (found()) return;
      await play(animate(y, hiddenY(), { duration: 0.25, ease: "easeIn" }));
      setMood("happy");
    }

    /** She stays hidden and the « o » becomes her face for a moment. */
    async function faceInO() {
      setOFace(true);
      await sleep(1900);
      setOFace(false);
    }

    async function seek() {
      foundRef.current = false;
      const until = Date.now() + SEEK_MS;
      let last = -1;
      let moves = 0;
      let spot = pick(HIDE_SPOTS);
      spotRef.current = spot;
      await dive(spot);
      seekingRef.current = true;
      setSeeking(true);
      while (!found() && Date.now() < until) {
        if (last !== -1) {
          // move to another hiding place, out of sight
          const others = [...HIDE_SPOTS, O_INDEX].filter((s) => s !== last);
          // the « o » face is the funniest hiding place: it comes at the latest on the third one
          spot = ++moves === 2 && last !== O_INDEX ? O_INDEX : pick(others);
          leftSpot.current = { i: last, until: Date.now() + GRACE_MS };
          spotRef.current = spot;
          await play(animate(x, kyaXAt(spot), { duration: 0.35, ease: "easeInOut" }));
        }
        last = spot;
        if (spot === O_INDEX) await faceInO();
        else await peek();
        if (found()) break;
        await sleep(rand(700, 1300));
      }
      seekingRef.current = false;
      setSeeking(false);
      setOFace(false);
      const wasFound = found();
      await popOut();
      setMood(wasFound ? "celebrate" : "wave");
      setSpeech(wasFound ? "Trouvée ! 🎉" : "Coucou ! Je suis là 😄");
      await sleep(2200);
      setSpeech(undefined);
      if (wasFound) {
        setMood("clap");
        await sleep(1600);
      }
      setMood("happy");
      await climbOnWord();
    }

    async function game(first: boolean) {
      setMood("wink");
      setSpeech(first ? "On joue à cache-cache ? Trouve-moi ! 🙈" : "On rejoue ? Trouve-moi ! 🙈");
      await sleep(2400);
      setSpeech(undefined);
      await seek();
    }

    async function run() {
      if (playIntro && !readIntroShown()) {
        await intro();
      } else {
        await sleep(1700);
        setMood(started ? "happy" : "celebrate");
        await sleep(1600);
        setMood("happy");
      }
      await perch(FIRST_PERCH_MS);
      let first = true;
      for (;;) {
        if (!document.hidden) {
          await game(first);
          first = false;
        }
        await perch(PERCH_MS);
      }
    }

    if (!reduced && !waiting) {
      run().catch((err) => {
        if (err !== CANCELLED) throw err;
      });
    }
    return () => {
      alive = false;
      seekingRef.current = false;
      timers.forEach((id) => window.clearTimeout(id));
      pending.clear();
      running.forEach((c) => c.stop());
    };
  }, [reduced, waiting, started, playIntro, scope, animateIn, x, y]);

  /** A letter is touched during the game: found her, or a little « Raté ! ». */
  function guess(i: number) {
    if (!seekingRef.current || foundRef.current) return;
    if (i === spotRef.current || (i === leftSpot.current.i && Date.now() < leftSpot.current.until)) {
      foundRef.current = true;
      wakers.current.forEach((wake) => wake());
      return;
    }
    setMiss({ i, key: Date.now() });
    void animateIn(`[data-letter="${i}"]`, { rotate: [0, -12, 10, -6, 0] }, { duration: 0.5 });
  }
  const onLetterKey = (i: number) => (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      guess(i);
    }
  };

  return (
    <div ref={scope} className="relative w-full self-stretch" style={{ height: KYA + 66 }}>
      {/* the word stands on the ground, in the middle of the stage */}
      <div className="absolute inset-x-0 bottom-0 flex justify-center pointer-events-none">
        <motion.div
          ref={word}
          initial="hidden"
          animate="show"
          variants={wordVariants}
          role={seeking ? "group" : "img"}
          aria-label={seeking ? "KyaCode : Kya se cache derrière une lettre, touche-la pour la trouver" : "KyaCode"}
          className="relative z-20 pointer-events-auto font-display text-[40px] sm:text-[54px] font-bold tracking-tight leading-none flex items-end"
        >
          {LETTERS.map((ch, i) => (
            <motion.span
              key={i}
              variants={letterPop}
              whileHover={reduced ? undefined : { y: -7, transition: { type: "spring", stiffness: 520, damping: 12 } }}
              className="relative inline-block"
              aria-hidden={seeking ? undefined : true}
            >
              <span
                data-letter={i}
                role={seeking ? "button" : undefined}
                tabIndex={seeking ? 0 : undefined}
                aria-label={seeking ? `Chercher derrière le « ${ch} »` : undefined}
                onClick={() => guess(i)}
                onKeyDown={onLetterKey(i)}
                className={"inline-block will-change-transform" + (seeking ? " cursor-pointer" : "")}
                style={{ color: i >= 3 ? "var(--accent)" : undefined, opacity: playIntro ? 0 : undefined }}
              >
                {i === O_INDEX && oFace ? (
                  <motion.span initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} className="inline-block">
                    <KyaFace />
                  </motion.span>
                ) : (
                  ch
                )}
              </span>
              {miss?.i === i && (
                <motion.span
                  key={miss.key}
                  initial={{ opacity: 0, y: 0 }}
                  animate={{ opacity: [0, 1, 1, 0], y: -30 }}
                  transition={{ duration: 1.1 }}
                  className="absolute inset-x-0 -top-3 text-center font-sans text-[12.5px] font-semibold whitespace-nowrap pointer-events-none"
                  style={{ color: "var(--ink-soft)" }}
                  aria-hidden="true"
                >
                  Raté !
                </motion.span>
              )}
            </motion.span>
          ))}
        </motion.div>
      </div>

      {/* the terminal of the intro, where the word will be: under Kya and under the flying letters */}
      {!termGone && (
        <div className="absolute inset-x-0 bottom-1 flex justify-center pointer-events-none" style={{ zIndex: 5 }}>
          <motion.div
            ref={term}
            initial={{ opacity: 0, y: 12, scale: 0.92 }}
            animate={outFlown ? { opacity: 0, scale: 0.85, transition: { duration: 0.5, delay: 0.5 } } : { opacity: 1, y: 0, scale: 1 }}
            className="rounded-xl px-3.5 py-2.5 font-mono text-left text-[13px] sm:text-[15px] leading-[1.6] shadow-lg"
            style={{ background: "var(--editor-bg)", color: "var(--editor-ink)", fontVariantLigatures: "none" }}
            aria-hidden="true"
          >
            <div className="whitespace-pre">
              <span style={{ color: "var(--editor-ink-soft)" }}>&gt;&gt;&gt; </span>
              {CODE.slice(0, typed)
                .split("")
                .map((c, k) => (
                  <span key={k} style={{ color: codeColor(k) }}>
                    {c}
                  </span>
                ))}
              <motion.span
                animate={printed ? { opacity: 0 } : { opacity: [1, 0, 1] }}
                transition={printed ? { duration: 0 } : { duration: 0.9, repeat: Infinity }}
              >
                ▌
              </motion.span>
              {/* the rest of the line, invisible: the terminal keeps its full width from the start */}
              <span style={{ visibility: "hidden" }}>{CODE.slice(typed)}</span>
            </div>
            <div className="whitespace-pre" style={{ visibility: printed ? "visible" : "hidden" }}>
              {LETTERS.map((c, i) => (
                <span key={i} data-out={i} style={{ opacity: outFlown ? 0 : 1 }}>
                  {c}
                </span>
              ))}
            </div>
          </motion.div>
        </div>
      )}

      {/* Kya: her canvas is moved along the stage; while she hides, her layer is cut at the top of the letters */}
      <div
        className="absolute inset-0 z-10"
        style={{ clipPath: clip === null ? undefined : `inset(-600px -600px ${clip}px -600px)`, pointerEvents: clip === null ? undefined : "none" }}
      >
        <motion.div className="absolute left-0" style={{ x, y, bottom: -FEET_OFFSET }}>
          <Mascot mood={reduced ? "wave" : mood} size={KYA} variant="3d" walking={walking} facing={facing} wander={false} speechBubble={speech} />
        </motion.div>
      </div>

      <p className="sr-only" aria-live="polite">
        {seeking ? "Kya joue à cache-cache derrière le mot KyaCode. Touche la lettre où elle se cache." : ""}
      </p>
    </div>
  );
}
