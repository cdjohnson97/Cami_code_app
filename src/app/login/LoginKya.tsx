"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Mascot } from "@/components/Mascot";
import { Typewriter } from "@/components/kyaStory/Typewriter";
import type { MascotMood } from "@/lib/types";
import type { KyaPose } from "./useLoginIntro";

/** Kya, next to the sign-in form: she gives her reasons to learn, one after the other, with a
 *  gesture each — and now and then she writes « KyaCode » in the air, letter by letter. */

type Act = { text: string; mood: MascotMood; write?: boolean; ms?: number };

const REASONS: Act[] = [
  { text: "Regarde, j’écris mon nom… en lettres de lumière !", mood: "coding", write: true, ms: 7600 },
  { text: "Coder, c’est apprendre à parler aux machines. Et elles t’obéissent !", mood: "idea" },
  { text: "Avec le code, tu inventes tes propres jeux, sites et applis.", mood: "celebrate" },
  { text: "À Brazzaville comme partout, le numérique a besoin de toi.", mood: "happy" },
  { text: "Comprendre l’intelligence artificielle, c’est ne plus en avoir peur.", mood: "think" },
  { text: "Un bug ? Pas grave : chaque erreur t’apprend quelque chose.", mood: "wink" },
  { text: "Et surtout, on s’amuse ensemble ! 🎉", mood: "clap" },
];

const HELLO: Record<"signin" | "signup", Act> = {
  // (after her entrance, she introduces herself)
  signin: { text: "Mbote ! Moi, c’est Kya. Ta progression t’attend.", mood: "wave" },
  signup: { text: "Mbote ! Moi, c’est Kya. Avec un compte, ta progression te suit partout.", mood: "wave" },
};

const PEEK: Act = { text: "Je ne regarde pas, promis ! 🙈", mood: "sleep" };
const ACT_MS = 6200;
const WORD = ["K", "y", "a", "C", "o", "d", "e"];
const LETTER_MS = 380;
/** Her walking speed, in px per second. */
const WALK_PX_S = 105;

export function LoginKya({
  mode,
  peeking,
  wide,
  reduced,
  intro = null,
}: {
  mode: "signin" | "signup";
  peeking: boolean;
  wide: boolean;
  reduced: boolean;
  /** her entrance (see useLoginIntro): while it plays, she says nothing and goes where it says */
  intro?: KyaPose | null;
}) {
  const entering = intro !== null;
  // -1: hello (depends on the mode), then the reasons in turn
  const [idx, setIdx] = useState(-1);
  // the line she has finished typing (she talks with her hands until then)
  const [typedText, setTypedText] = useState("");
  // after writing her name, she claps
  const [proud, setProud] = useState(false);

  const act = peeking ? PEEK : idx < 0 ? HELLO[mode] : REASONS[idx];

  // next line once this one has been read (paused while she isn't looking)
  useEffect(() => {
    if (peeking || reduced || entering) return;
    const id = window.setTimeout(() => {
      setProud(false);
      setIdx((i) => (i + 1) % REASONS.length);
    }, act.ms ?? ACT_MS);
    return () => window.clearTimeout(id);
  }, [idx, peeking, reduced, act.ms, entering]);

  // the name is written, then she applauds herself
  useEffect(() => {
    if (!act.write || peeking || reduced || entering) return;
    const id = window.setTimeout(() => setProud(true), WORD.length * LETTER_MS + 900);
    return () => window.clearTimeout(id);
  }, [act.write, peeking, reduced, idx, entering]);

  const mood: MascotMood = proud ? "clap" : act.mood;
  const writing = !!act.write && !peeking && !reduced && !entering;
  const size = wide ? 200 : 110;

  // Once she has said her line, she strolls about her space (the column next to the form).
  const area = useRef<HTMLDivElement>(null);
  const [stroll, setStroll] = useState({ x: 0, walking: false, facing: 0 as -1 | 0 | 1, ms: 0 });
  const said = typedText === act.text;
  // a walk that has started goes to its end (even if the next line begins meanwhile)
  const arrive = useRef(0);
  useEffect(() => () => window.clearTimeout(arrive.current), []);
  useEffect(() => {
    if (!said || reduced || peeking || act.write || entering) return;
    const timers: number[] = [];
    const step = (after: number) =>
      timers.push(
        window.setTimeout(() => {
          const room = Math.max(0, ((area.current?.clientWidth ?? 0) - size) / 2 - 8);
          if (room < 30) return;
          setStroll((s) => {
            // somewhere else, at least a few steps away
            let to = (Math.random() * 2 - 1) * room;
            if (Math.abs(to - s.x) < room * 0.45) to = s.x > 0 ? -room * (0.4 + Math.random() * 0.6) : room * (0.4 + Math.random() * 0.6);
            const ms = (Math.abs(to - s.x) / WALK_PX_S) * 1000;
            window.clearTimeout(arrive.current);
            arrive.current = window.setTimeout(() => setStroll((c) => ({ ...c, walking: false, facing: 0 })), ms);
            return { x: to, walking: true, facing: to > s.x ? 1 : -1, ms };
          });
        }, after),
      );
    step(450);
    return () => timers.forEach(window.clearTimeout);
  }, [said, reduced, peeking, act.write, size, idx, entering]);

  return (
    <div ref={area} className="flex flex-row items-end justify-center gap-3 md:flex-col md:items-center md:gap-4">
      {/* what she says, for screen readers (on a phone, it is all they get) */}
      <span className="sr-only" aria-live="polite">
        {entering ? "" : act.text}
      </span>
      {/* her bubble: on a computer only (on a phone, it pushed her around: there she moves without a word) */}
      <div className="relative hidden max-w-[340px] md:block">
        {/* (no bubble during her entrance: she comes in, then she talks) */}
        <AnimatePresence mode="wait" initial={false}>
          {!entering && (
          <motion.p
            key={act.text}
            initial={reduced ? false : { opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? {} : { opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.25 }}
            className="font-display m-0 min-h-[3.1em] rounded-2xl px-4 py-3 text-[15.5px] leading-snug md:text-[18px]"
            style={{ background: "var(--paper)", boxShadow: "var(--shadow-lg)", border: "1px solid var(--line)" }}
          >
            <span aria-hidden="true">
              <Typewriter text={act.text} instant={reduced} onDone={() => setTypedText(act.text)} />
            </span>
          </motion.p>
          )}
        </AnimatePresence>
      </div>

      {/* (the space at the top is where she writes her name) */}
      <motion.div
        data-kya-home
        className="relative shrink-0"
        style={{ paddingTop: wide ? 58 : 34 }}
        initial={false}
        animate={{ x: intro ? intro.x : stroll.x }}
        transition={
          intro
            ? intro.ms > 0
              ? { duration: intro.ms / 1000, ease: intro.ease ?? "linear" }
              : intro.ms === 0
                ? { duration: 0 }
                : { type: "spring", ...(intro.spring ?? { stiffness: 120, damping: 20 }) }
            : stroll.walking
              ? { duration: stroll.ms / 1000, ease: "linear" }
              : { type: "spring", stiffness: 120, damping: 20 }
        }
      >
        {/* « KyaCode », written in the air above her, one letter at a time */}
        <AnimatePresence>
          {writing && (
            <motion.div
              key={`word-${idx}`}
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 z-10 flex -translate-x-1/2 font-display font-semibold"
              style={{ top: 0, fontSize: wide ? 42 : 26 }}
              exit={{ opacity: 0, y: -24, filter: "blur(6px)", transition: { duration: 0.6 } }}
            >
              {WORD.map((ch, i) => (
                <motion.span
                  key={i}
                  initial={{ opacity: 0, y: 26, scale: 0.3, rotate: -20 }}
                  animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                  transition={{ delay: 0.3 + i * (LETTER_MS / 1000), type: "spring", stiffness: 420, damping: 15 }}
                  style={{
                    color: i < 3 ? "var(--ink)" : "var(--accent)",
                    textShadow: "0 0 18px color-mix(in srgb, var(--accent) 55%, transparent)",
                  }}
                >
                  {ch}
                </motion.span>
              ))}
              {/* the little spark that writes */}
              <motion.span
                className="absolute top-1/2 h-2.5 w-2.5 rounded-full"
                style={{ background: "var(--accent)", boxShadow: "0 0 12px 4px color-mix(in srgb, var(--accent) 60%, transparent)" }}
                initial={{ left: "0%", opacity: 0 }}
                animate={{ left: ["0%", "100%"], opacity: [0, 1, 1, 0] }}
                transition={{ delay: 0.25, duration: (WORD.length * LETTER_MS) / 1000 + 0.2, ease: "linear" }}
              />
            </motion.div>
          )}
        </AnimatePresence>
        {/* what she lets out while pushing (« Hmmmf ! », « Hop ! ») */}
        <AnimatePresence>
          {intro?.effort && (
            <motion.span
              key={intro.effort}
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1 z-10 -translate-x-1/2 whitespace-nowrap font-display font-bold"
              style={{ color: "var(--accent)", fontSize: wide ? 24 : 17, textShadow: "0 2px 0 var(--bg)" }}
              initial={{ opacity: 0, y: 10, scale: 0.5, rotate: -8 }}
              animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, y: -14, transition: { duration: 0.25 } }}
              transition={{ type: "spring", stiffness: 480, damping: 16 }}
            >
              {intro.effort}
            </motion.span>
          )}
        </AnimatePresence>
        {/* forcing: drops of sweat fly off her head */}
        {intro?.strain &&
          [-1, 1].map((side) => (
            <motion.span
              key={side}
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 z-10 text-[15px]"
              style={{ top: wide ? 60 : 34 }}
              initial={{ opacity: 0, x: 0, y: 0 }}
              animate={{ opacity: [0, 1, 0], x: [0, side * 34], y: [0, -16] }}
              transition={{ duration: 0.8, repeat: Infinity, delay: side > 0 ? 0.4 : 0, ease: "easeOut" }}
            >
              💧
            </motion.span>
          ))}
        {/* (while she forces, she trembles) */}
        <motion.div
          animate={intro?.strain ? { x: [0, -2.5, 2.5, -2, 2, 0] } : { x: 0 }}
          transition={intro?.strain ? { duration: 0.3, repeat: Infinity, ease: "linear" } : { duration: 0.1 }}
        >
        <Mascot
          mood={intro ? intro.mood : stroll.walking ? "happy" : mood}
          size={size}
          talking={wide && !entering && !said && !peeking}
          walking={intro ? intro.walking : stroll.walking}
          facing={intro ? intro.facing : stroll.facing}
          wander={false}
        />
        </motion.div>
      </motion.div>
    </div>
  );
}
