"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useAnimate, useReducedMotion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import type { MascotMood } from "@/lib/types";
import { Mascot } from "../Mascot";
import { Confetti } from "../Confetti";
import { AppLink } from "../AppLink";
import { Backdrop } from "./Backdrop";
import { SCENES } from "./scenes";
import type { Line, StoryApi, StoryCtx } from "./types";

/**
 * « L'histoire de Kya » (/kya): a full-screen story where Kya introduces herself and tells her
 * journey through the course, scene by scene, with something to do in each one, and ends by
 * inviting the reader to live it and build their own AI. One 3D Kya for the whole story (never
 * remounted); what she says is typed out under her, her mood follows each line.
 * Design: docs/superpowers/specs/2026-12-09-histoire-de-kya-design.md.
 */

const TYPE_MS = 24;
/** Reading time left after a line is fully typed, before the next one starts. */
const holdFor = (text: string) => 900 + text.length * 30;

const WIDE = "(min-width: 768px)";
const subscribeWide = (cb: () => void) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const useWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => true);

/** Types `text` out; calls onDone once it is all shown (straight away when `instant`). */
function Typewriter({ text, instant, onDone }: { text: string; instant: boolean; onDone: () => void }) {
  const chars = Array.from(text); // code points, so an emoji is never cut in half
  const [n, setN] = useState(0);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });
  const finished = instant || n >= chars.length;
  useEffect(() => {
    if (finished) {
      const id = window.setTimeout(() => doneRef.current(), 0);
      return () => window.clearTimeout(id);
    }
    const id = window.setInterval(() => setN((k) => k + 1), TYPE_MS);
    return () => window.clearInterval(id);
  }, [finished]);
  return (
    <>
      {finished ? text : chars.slice(0, n).join("")}
      {!finished && <span className="inline-block w-[2px] h-[1em] align-[-0.12em] ml-0.5 animate-pulse" style={{ background: "currentColor" }} />}
    </>
  );
}

export function KyaStoryPage() {
  const reduced = !!useReducedMotion();
  const name = useAppStore((s) => s.name);
  const gender = useAppStore((s) => s.gender);
  const goTo = useAppStore((s) => s.goTo);
  const wide = useWide();

  const [aiName, setAiName] = useState("");
  const ctx: StoryCtx = { name, gender, reduced, aiName };

  const [sceneIdx, setSceneIdx] = useState(0);
  const [lines, setLines] = useState<Line[]>(() => SCENES[0].intro(ctx));
  const [lineIdx, setLineIdx] = useState(0);
  const [lineKey, setLineKey] = useState(0);
  const [instant, setInstant] = useState(reduced);
  const [lineDone, setLineDone] = useState(false);
  const [widgetOn, setWidgetOn] = useState(false);
  const [mood, setMood] = useState<MascotMood>("sleep");
  const [confetti, setConfetti] = useState(0);
  const [waking, setWaking] = useState(false);
  const [kyaScope, animateKya] = useAnimate<HTMLDivElement>();
  const hold = useRef<number | null>(null);
  const timers = useRef(new Set<number>());

  const scene = SCENES[sceneIdx];
  const line = lines[lineIdx];
  const dark = scene.backdrop === "night";
  const last = SCENES.length - 1;

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
    return id;
  };
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((id) => window.clearTimeout(id));
  }, []);

  const clearHold = () => {
    if (hold.current) window.clearTimeout(hold.current);
    hold.current = null;
  };

  function startLine(list: Line[], idx: number) {
    setLineIdx(idx);
    setLineKey((k) => k + 1);
    setInstant(reduced);
    setLineDone(false);
    const m = list[idx]?.mood;
    if (m) setMood(m);
  }

  function say(list: Line[]) {
    clearHold();
    setLines(list);
    startLine(list, 0);
  }

  function onTyped() {
    setLineDone(true);
    if (lineIdx < lines.length - 1) {
      const list = lines;
      const next = lineIdx + 1;
      hold.current = later(() => startLine(list, next), holdFor(lines[lineIdx].text));
    } else {
      setWidgetOn(true);
    }
  }

  /** Click on the caption: finish the line now, or go straight to the next one. */
  function hurry() {
    if (!lineDone) setInstant(true);
    else if (lineIdx < lines.length - 1) {
      clearHold();
      startLine(lines, lineIdx + 1);
    }
  }

  function goScene(i: number) {
    clearHold();
    setSceneIdx(i);
    setWidgetOn(false);
    say(SCENES[i].intro(ctx));
    if (SCENES[i].confettiOnEnter) setConfetti((c) => c + 1);
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }

  async function hop() {
    if (reduced || !kyaScope.current) return;
    await animateKya(kyaScope.current, { y: [0, -54, 0], scaleY: [1, 1.05, 1] }, { duration: 0.48, ease: "easeOut" });
  }

  function wake() {
    if (sceneIdx !== 0 || waking) return;
    setWaking(true);
    say([{ text: "Hein ? Quoi ? Oh !", mood: "curious" }]);
    later(() => {
      setMood("celebrate");
      void hop();
    }, 800);
    later(() => {
      setWaking(false);
      goScene(1);
    }, 1900);
  }

  const next = () => (sceneIdx === 0 ? wake() : sceneIdx < last && goScene(sceneIdx + 1));
  const prev = () => sceneIdx > 1 && goScene(sceneIdx - 1);

  // Keyboard: → next, ← back, Échap leaves. Not while typing in a field.
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyRef.current = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === "Escape") goTo("home");
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const api: StoryApi = {
    ctx,
    say,
    setMood,
    hop,
    confetti: () => setConfetti((c) => c + 1),
    setAiName,
    restart: () => goScene(1),
  };

  const Widget = scene.Widget;
  const showWidget = !!Widget && widgetOn;
  const kyaSize = wide ? 210 : 150;
  const ink = dark ? "#EAF3FC" : "var(--ink)";

  return (
    <div className="relative min-h-[100dvh] w-full flex flex-col" style={{ color: ink }}>
      <Backdrop id={scene.backdrop} reduced={reduced} />

      {/* top bar: leave, progress, skip to the end */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-4 md:px-8 pt-4">
        <AppLink to="home" className="text-[14px] font-semibold no-underline rounded-lg px-2.5 py-1.5" style={{ color: ink, opacity: 0.8 }}>
          ✕ Quitter
        </AppLink>
        <nav aria-label="Scènes de l'histoire" className="flex items-center gap-1.5">
          {SCENES.map((s, i) => (
            <button
              key={s.id}
              aria-label={`Scène ${i + 1} sur ${SCENES.length}`}
              aria-current={i === sceneIdx ? "step" : undefined}
              disabled={i === 0 || sceneIdx === 0}
              onClick={() => goScene(i)}
              className="h-2 rounded-full transition-all"
              style={{
                width: i === sceneIdx ? 22 : 8,
                background: i === sceneIdx ? (dark ? "#EAF3FC" : (s.color ?? "var(--accent)")) : dark ? "rgba(234,243,252,0.3)" : "var(--line-strong)",
              }}
            />
          ))}
        </nav>
        {sceneIdx > 0 && sceneIdx < last ? (
          <button className="text-[13px] font-semibold rounded-lg px-2.5 py-1.5" style={{ color: ink, opacity: 0.7 }} onClick={() => goScene(last)}>
            Passer ⏭
          </button>
        ) : (
          <span className="w-[70px]" />
        )}
      </header>

      {/* the stage: Kya + what she says, and the scene's interactive part */}
      <main className="relative z-10 flex-1 flex flex-col md:flex-row items-center justify-center gap-6 md:gap-12 px-4 md:px-10 py-6 max-w-[1120px] w-full mx-auto">
        <motion.div layout={!reduced} transition={{ type: "spring", stiffness: 140, damping: 22 }} className="flex flex-col items-center text-center shrink-0 w-full md:w-[420px]">
          <AnimatePresence mode="wait">
            {scene.chip && (
              <motion.span
                key={scene.chip}
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="text-[12px] font-bold uppercase tracking-wide rounded-full px-3 py-1 mb-1"
                style={{ color: scene.color, background: "var(--paper)", border: `1.5px solid ${scene.color}` }}
              >
                {scene.chip}
              </motion.span>
            )}
          </AnimatePresence>

          <div className="relative">
            {/* moonlight on Kya at night, so she doesn't melt into the dark */}
            {dark && (
              <div
                aria-hidden="true"
                className="absolute -inset-[35%] rounded-full pointer-events-none"
                style={{ background: "radial-gradient(circle, rgba(124,196,242,0.3) 0%, rgba(124,196,242,0.08) 40%, transparent 65%)" }}
              />
            )}
            {/* Z z z while she sleeps */}
            {sceneIdx === 0 && !waking && !reduced && (
              <div className="absolute -top-2 right-2 pointer-events-none" aria-hidden="true">
                {[0, 1, 2].map((k) => (
                  <motion.span
                    key={k}
                    className="absolute font-display font-bold"
                    style={{ fontSize: 18 + k * 7, color: "#BFE0F7" }}
                    animate={{ x: [0, 14 + k * 8], y: [0, -46 - k * 12], opacity: [0, 1, 0] }}
                    transition={{ duration: 2.6, repeat: Infinity, delay: k * 0.85, ease: "easeOut" }}
                  >
                    z
                  </motion.span>
                ))}
              </div>
            )}
            <div
              ref={kyaScope}
              onClick={sceneIdx === 0 ? wake : undefined}
              className={sceneIdx === 0 ? "cursor-pointer" : ""}
              role={sceneIdx === 0 ? "button" : undefined}
              aria-label={sceneIdx === 0 ? "Réveiller Kya" : undefined}
            >
              <Mascot mood={mood} size={kyaSize} variant="3d" wander={false} interactive={sceneIdx !== 0} />
            </div>
          </div>

          {/* what Kya says */}
          <div
            onClick={hurry}
            className="relative mt-3 w-full max-w-[460px] min-h-[96px] rounded-2xl px-5 py-4 text-left cursor-pointer"
            style={
              dark
                ? { background: "rgba(10,34,56,0.55)", border: "1px solid rgba(234,243,252,0.18)" }
                : { background: "var(--paper)", border: "1px solid var(--line)", boxShadow: "var(--shadow-lg)" }
            }
          >
            {/* the bubble's tail, pointing at Kya */}
            <span
              className="absolute -top-[9px] left-1/2 -translate-x-1/2 w-4 h-4 rotate-45"
              style={dark ? { background: "rgba(10,34,56,0.55)", borderLeft: "1px solid rgba(234,243,252,0.18)", borderTop: "1px solid rgba(234,243,252,0.18)" } : { background: "var(--paper)", borderLeft: "1px solid var(--line)", borderTop: "1px solid var(--line)" }}
            />
            {!line?.narrator && (
              <span className="block text-[11.5px] font-bold uppercase tracking-wide mb-1" style={{ color: dark ? "#7CC4F2" : (scene.color ?? "var(--accent)") }}>
                Kya
              </span>
            )}
            <p aria-hidden="true" className={`${line?.narrator ? "italic text-[18px]" : "text-[18px] md:text-[19.5px]"} leading-snug font-display`}>
              {line && <Typewriter key={lineKey} text={line.text} instant={instant} onDone={onTyped} />}
            </p>
            <p className="sr-only" aria-live="polite">{line?.text}</p>
          </div>
        </motion.div>

        <AnimatePresence mode="wait">
          {showWidget && Widget && (
            <motion.div
              key={scene.id}
              layout={!reduced}
              initial={{ opacity: 0, x: wide ? 40 : 0, y: wide ? 0 : 30, scale: 0.97 }}
              animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 160, damping: 22 }}
              className="w-full md:flex-1 md:max-w-[540px]"
              style={{ color: "var(--ink)" }}
            >
              <Widget api={api} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* bottom navigation, always in reach on a phone */}
      <footer
        className="sticky bottom-0 z-10 flex items-center justify-center gap-3 px-4 pt-6 pb-4 md:[background:none]!"
        style={{ background: dark ? "linear-gradient(to top, rgba(5,20,36,0.92) 55%, transparent)" : "linear-gradient(to top, var(--bg) 55%, transparent)" }}
      >
        {sceneIdx === 0 ? (
          <motion.button
            className="btn-primary"
            onClick={wake}
            disabled={waking}
            animate={reduced || waking ? {} : { scale: [1, 1.06, 1] }}
            transition={{ duration: 1.4, repeat: Infinity }}
          >
            ☝️ Réveiller Kya
          </motion.button>
        ) : (
          <>
            {sceneIdx > 1 && (
              <button className="btn-ghost" onClick={prev} style={{ background: "var(--paper)" }} aria-label="Scène précédente">
                ←
              </button>
            )}
            {sceneIdx < last && (
              <button className={widgetOn ? "btn-primary" : "btn-ghost"} onClick={next} style={widgetOn ? undefined : { background: "var(--paper)" }}>
                Suivant →
              </button>
            )}
          </>
        )}
      </footer>

      <Confetti token={confetti} />
    </div>
  );
}
