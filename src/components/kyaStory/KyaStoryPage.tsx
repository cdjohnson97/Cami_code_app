"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { animate, AnimatePresence, motion, useAnimate, useReducedMotion, type AnimationPlaybackControls } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import type { MascotMood } from "@/lib/types";
import { Mascot } from "../Mascot";
import { Confetti } from "../Confetti";
import { AppLink } from "../AppLink";
import { Backdrop } from "./Backdrop";
import { SCENES } from "./scenes";
import { MiniBot } from "./MiniBot";
import { Typewriter } from "./Typewriter";
import { DOCK_LEFT, DOCK_SCALE, DOCK_SPACE, dockBottom, FOOTER_SPACE, KyaDock, useKeyboardInset } from "./KyaDock";
import type { Friend, Line, Scene, StoryApi, StoryCtx } from "./types";
import type { Act, Step } from "@/lib/storyScripts";
import type { Beat } from "@/lib/storyChallenges";
import { setSoundEnabled, sfx } from "@/lib/sfx";

/**
 * « L'histoire de Kya » (/kya): a full-screen story where Kya introduces herself and tells her
 * journey through the course, scene by scene, with something to do in each one, and ends by
 * inviting the reader to live it and build their own AI. One 3D Kya for the whole story (never
 * remounted); what she says is typed out under her, her mood follows each line.
 * Design: docs/superpowers/specs/2026-12-09-histoire-de-kya-design.md.
 */

/** Reading time left after a line is fully typed, before the next one starts. */
const holdFor = (text: string) => 900 + text.length * 30;

const WIDE = "(min-width: 768px)";
const subscribeWide = (cb: () => void) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const useWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => true);

export function KyaStoryPage() {
  const markKyaStorySeen = useAppStore((s) => s.markKyaStorySeen);
  return <StoryPlayer scenes={SCENES} sleeping exitTo="home" onOpen={markKyaStorySeen} />;
}

/**
 * The story player, shared by Kya's story (/kya) and the « grand O » journeys: one 3D Kya, scenes
 * walked one after the other. `sleeping`: scene 0 is Kya asleep (tap to wake her up).
 */
export function StoryPlayer({
  scenes,
  sleeping = false,
  exitTo,
  onOpen,
}: {
  scenes: Scene[];
  sleeping?: boolean;
  /** goTo() target of ✕ Quitter and Échap */
  exitTo: string;
  onOpen?: () => void;
}) {
  const SCENES = scenes;
  const reduced = !!useReducedMotion();
  const name = useAppStore((s) => s.name);
  const gender = useAppStore((s) => s.gender);
  const goTo = useAppStore((s) => s.goTo);
  const soundOn = useAppStore((s) => s.soundOn);
  const setSoundOn = useAppStore((s) => s.setSoundOn);
  // Kya's story: opened = seen, even if left half-way (lib/landing.ts)
  const onOpenRef = useRef(onOpen);
  useEffect(() => {
    onOpenRef.current?.();
  }, []);
  const wide = useWide();
  useEffect(() => setSoundEnabled(soundOn), [soundOn]);

  const [aiName, setAiName] = useState("");
  const [aiHue, setAiHue] = useState(70);
  const ctx: StoryCtx = { name, gender, reduced, aiName, aiHue };
  // async sequences (scene changes) read the context as it is when they finish, not when they began
  const ctxRef = useRef(ctx);
  useEffect(() => {
    ctxRef.current = ctx;
  });

  const [sceneIdx, setSceneIdx] = useState(0);
  const [lines, setLines] = useState<Line[]>(() => SCENES[0].intro(ctx));
  const [lineIdx, setLineIdx] = useState(0);
  const [lineKey, setLineKey] = useState(0);
  const [instant, setInstant] = useState(reduced);
  const [lineDone, setLineDone] = useState(false);
  const [widgetOn, setWidgetOn] = useState(false);
  const [mood, setMood] = useState<MascotMood>(() => (sleeping ? "sleep" : (SCENES[0].intro(ctx)[0]?.mood ?? "happy")));
  const [confetti, setConfetti] = useState(0);
  const [waking, setWaking] = useState(false);
  const [kyaScope, animateKya] = useAnimate<HTMLDivElement>();
  // phone: when Kya and what she says are scrolled mostly out of sight (writing code under
  // her: once a third of the block is gone, her face is), Kya herself leaves the top of the page
  // and comes down to the bottom of the screen, smaller, and keeps talking there (KyaDock)
  // Watched: Kya's place at the top (its height never changes, even while she is down at the
  // bottom). Less than half of it in view → she goes down; more → she comes back up.
  const kyaSlot = useRef<HTMLDivElement>(null);
  const [captionOut, setCaptionOut] = useState(false);
  const keyboard = useKeyboardInset();
  useEffect(() => {
    const el = kyaSlot.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setCaptionOut(e.intersectionRatio < 0.5), { threshold: [0, 0.25, 0.5, 0.75, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const hold = useRef<number | null>(null);
  const timers = useRef(new Set<number>());

  // Kya walks: across the stage while she talks, off and on again between scenes.
  const [walk, setWalk] = useState<{ on: boolean; facing: -1 | 0 | 1 }>({ on: false, facing: 0 });
  const kyaX = useRef(0);
  const walkToken = useRef(0);
  const strollN = useRef(0);
  // scene change in progress: Kya walks out, the camera pans, she walks into the next scene
  const busy = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const [dir, setDir] = useState(1);
  const [sweep, setSweep] = useState(0);
  // robot friends (« classes » scene) and the dance they do with Kya
  const [crew, setCrew] = useState<Friend[]>([]);
  const [dancing, setDancing] = useState(false);
  const dancingRef = useRef(false);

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
    if (list[idx] && !list[idx].narrator) sfx.line();
    // every other line, she takes a few steps while she talks (never during a dance)
    if (idx > 0 && idx % 2 === 1 && !busy.current && !dancingRef.current) stroll();
  }

  /** Walks Kya (and her friends on the podium) to `x` px from the middle of the stage. */
  async function walkTo(x: number, speed = 140) {
    const el = kyaScope.current;
    const d = x - kyaX.current;
    if (reduced || !el || Math.abs(d) < 4) return;
    const token = ++walkToken.current;
    kyaX.current = x;
    setWalk({ on: true, facing: d > 0 ? 1 : -1 });
    await animateKya(el, { x }, { duration: Math.max(0.45, Math.abs(d) / speed), ease: "easeInOut" });
    if (walkToken.current === token) setWalk({ on: false, facing: 0 });
  }

  function stroll() {
    const reach = wide ? 64 : 26;
    const spots = [-reach, reach * 0.55, 0, reach, -reach * 0.5, 0];
    void walkTo(spots[strollN.current++ % spots.length]);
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

  function arrive(i: number) {
    sfx.theme(SCENES[i].backdrop);
    say(SCENES[i].intro(ctxRef.current));
    if (SCENES[i].confettiOnEnter) setConfetti((c) => c + 1);
  }

  /**
   * Next scene: Kya turns and walks off the side she's heading to, the decor pans with her, she
   * walks back in from the other side into the new scene, and only then starts talking.
   */
  async function goScene(i: number) {
    if (busy.current || i === sceneIdx) return;
    clearHold();
    const d = i > sceneIdx ? 1 : -1;
    setWidgetOn(false);
    setDir(d);
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    const el = kyaScope.current;
    if (reduced || !el) {
      setSceneIdx(i);
      setCrew([]);
      arrive(i);
      return;
    }
    busy.current = true;
    walkToken.current++;
    setLeaving(true);
    sfx.whoosh();
    // she turns towards where she's going, takes her time to walk off while fading out…
    setWalk({ on: true, facing: d as 1 | -1 });
    await pause(380);
    setSweep((k) => k + 1);
    const off = Math.min(Math.max(window.innerWidth * 0.42, 240), 460);
    await animateKya(el, { x: d * off, opacity: [1, 1, 0] }, { duration: 1.9, ease: "easeInOut" });
    // …the decor pans to the next scene while she's away…
    setSceneIdx(i);
    setCrew([]);
    setDancing(false);
    kyaX.current = 0;
    await animateKya(el, { x: -d * off, y: 0, opacity: 0 }, { duration: 0 });
    await pause(420);
    // …and she walks calmly into it from the other side
    await animateKya(el, { x: 0, opacity: [0, 1, 1] }, { duration: 2.1, ease: [0.25, 0.1, 0.25, 1] });
    setWalk({ on: false, facing: 0 });
    await pause(250);
    setLeaving(false);
    busy.current = false;
    arrive(i);
  }

  async function hop() {
    if (reduced || !kyaScope.current) return;
    await animateKya(kyaScope.current, { y: [0, -54, 0], scaleY: [1, 1.05, 1] }, { duration: 0.48, ease: "easeOut" });
  }

  function wake() {
    if (sceneIdx !== 0 || waking) return;
    setWaking(true);
    sfx.wake();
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


  // ---- robot friends --------------------------------------------------------------------------
  function addFriend(f: { name: string; hue: number }) {
    setCrew((c) => (c.some((x) => x.name === f.name) ? c : [...c, { ...f, state: "new" }]));
    sfx.pop();
    const set = (state: Friend["state"]) => setCrew((c) => c.map((x) => (x.name === f.name ? { ...x, state } : x)));
    later(() => set("walking"), reduced ? 300 : 1000);
    later(() => set("here"), reduced ? 300 : 2200);
  }

  /** Everyone walks across the podium together, then they dance with Kya. */
  async function together() {
    if (dancingRef.current || busy.current) return;
    dancingRef.current = true;
    setDancing(true);
    clearHold();
    say([{ text: "Tout le monde avec moi ! On marche ensemble… 🎶", mood: "happy" }]);
    const reach = wide ? 90 : 34;
    await walkTo(-reach, 110);
    await walkTo(reach, 110);
    await walkTo(0, 110);
    if (!reduced) {
      setDanceMode(true);
      sfx.dance();
      setMood("celebrate");
      await pause(1400);
      setMood("clap");
      await hop();
      await hop();
      await pause(700);
      setMood("victory");
      await hop();
      await pause(1300);
      setDanceMode(false);
    }
    dancingRef.current = false;
    setDancing(false);
    say([{ text: "Quelle équipe ! Une classe, et chaque robot est unique. 💙", mood: "clap" }]);
  }
  const [danceMode, setDanceMode] = useState(false);

  // ---- actions written by the reader (loops, the Robot method…) ------------------------------
  const [performing, setPerforming] = useState(false);
  // what each robot is doing right now (robots of one beat move at the same moment) and saying
  const [crewAct, setCrewAct] = useState<{ acts: Record<string, Act>; says: Record<string, string>; key: number }>({ acts: {}, says: {}, key: 0 });
  const [bubble, setBubble] = useState<{ text: string; key: number } | null>(null);
  const shout = (text: string) => setBubble((b) => ({ text, key: (b?.key ?? 0) + 1 }));

  const actSound = (act: Act) =>
    ({ sauter: sfx.jump, saluer: sfx.wave, applaudir: sfx.clap, danser: sfx.dance, tourner: sfx.spin, marcher: sfx.walk })[act]();

  /** Kya does one action (resolves when it's over). */
  async function kyaDoes(act: Act) {
    actSound(act);
    if (act === "sauter") {
      await hop();
      if (reduced) await pause(300);
    } else if (act === "saluer" || act === "applaudir") {
      setMood(act === "saluer" ? "wave" : "clap");
      await pause(1000);
    } else if (act === "danser") {
      setMood("celebrate");
      await hop();
      await walkTo(wide ? 26 : 14, 120);
      await walkTo(0, 120);
    } else if (act === "tourner") {
      if (!reduced) {
        setWalk({ on: true, facing: -1 });
        await pause(380);
        setWalk({ on: true, facing: 1 });
        await pause(420);
        setWalk({ on: false, facing: 0 });
      }
      await pause(250);
    } else if (act === "marcher") {
      const reach = wide ? 70 : 30;
      await walkTo(reach, 120);
      await walkTo(0, 120);
    }
  }

  /** Kya plays the steps of the reader's program (AFFICHER shows in a bubble above her). */
  async function perform(steps: Step[], opts: { onStep?: (k: number) => void } = {}) {
    if (busy.current) return;
    setPerforming(true);
    clearHold();
    for (let k = 0; k < steps.length; k++) {
      const st = steps[k];
      opts.onStep?.(k);
      if (st.kind === "say") {
        shout(st.text);
        sfx.say();
        await pause(1300);
      } else await kyaDoes(st.act);
      setMood("happy");
    }
    setBubble(null);
    opts.onStep?.(-1);
    setPerforming(false);
  }

  /**
   * The robots on the podium play the reader's program, beat by beat: in a beat, every robot
   * named does its gesture at the same moment. When the whole team moves together, Kya joins in.
   */
  async function performCrew(beats: Beat[]) {
    if (busy.current) return;
    setPerforming(true);
    clearHold();
    const team = crew.filter((f) => f.state === "here").length;
    for (const beat of beats) {
      const acts: Record<string, Act> = {};
      const says: Record<string, string> = {};
      for (const e of beat) {
        if (e.act) acts[e.who] = e.act;
        if (e.say !== undefined) says[e.who] = e.say;
      }
      setCrewAct((c) => ({ acts, says, key: c.key + 1 }));
      const act = beat[0].act;
      const all = team > 0 && beat.length >= team;
      if (all && act) await Promise.all([kyaDoes(act), pause(900)]);
      else {
        // one robot on its own: Kya watches
        if (act) actSound(act);
        else sfx.say();
        setMood(all ? "happy" : "curious");
        await pause(beat.some((e) => e.say !== undefined) ? 1600 : act === "marcher" ? 1200 : act === "tourner" ? 1000 : 850);
      }
      setCrewAct((c) => ({ acts: {}, says: c.says, key: c.key }));
      await pause(160);
    }
    setCrewAct((c) => ({ acts: {}, says: {}, key: c.key + 1 }));
    setMood("happy");
    setPerforming(false);
  }
  const pause = (ms: number) => new Promise<void>((r) => later(r, ms));

  // Kya hasn't finished her story (a line still being typed, or more lines to come), or she's
  // busy acting: « Suivant » waits for her
  const speaking = !!line && (!lineDone || lineIdx < lines.length - 1);
  const locked = speaking || leaving || dancing || performing || waking;
  const next = () => {
    if (locked) return;
    if ((sleeping && sceneIdx === 0)) wake();
    else if (sceneIdx < last) void goScene(sceneIdx + 1);
  };
  const first = sleeping ? 1 : 0;
  const prev = () => sceneIdx > first && void goScene(sceneIdx - 1);

  // Keyboard: → next, ← back, Échap leaves. Not while typing in a field.
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyRef.current = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === "Escape") goTo(exitTo);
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
    confetti: () => {
      sfx.success();
      setConfetti((c) => c + 1);
    },
    setAi: (n, h) => {
      setAiName(n);
      setAiHue(h);
    },
    restart: () => void goScene(sleeping ? 1 : 0),
    crew,
    addFriend,
    together,
    dancing,
    perform,
    performCrew,
    performing,
  };

  const Widget = scene.Widget;
  const showWidget = !!Widget && widgetOn;
  const kyaSize = wide ? 210 : 150;
  const botSize = wide ? 46 : 36;
  const secretIdx = SCENES.findIndex((s) => s.id === "secret");
  const podium = scene.id === "classes";
  const talking = !!line && !line.narrator && !lineDone && !leaving;
  const docked = !wide && !(sleeping && sceneIdx === 0) && !leaving && captionOut && !!line;

  // Kya's trip between her place at the top and the bottom of the screen (FLIP): she is taken out
  // of the page (fixed, at the bottom, smaller; her place keeps its height so nothing jumps), then
  // animated from where she was to where she lands. Same element, same 3D canvas: she keeps every
  // movement (walking, hops, gestures, talking). And back up when her place is in view again.
  const dockEl = useRef<HTMLDivElement>(null);
  const trip = useRef<AnimationPlaybackControls | null>(null);
  useEffect(() => () => trip.current?.stop(), []);
  const wasDocked = useRef(false);
  const bottomPx = dockBottom(keyboard);
  // On the podium, her robot friends stand on each side of her (see crewSide) and come down with
  // her: the left ones must stay on screen, and the little bubble starts after the right ones.
  const team = podium ? crew.filter((f) => f.state !== "new").length : 0;
  const teamLeft = Math.max(0, Math.floor(team / 2) * botSize + kyaSize * 0.2 - kyaSize / 2);
  // (+8: the robots are a little wider than botSize; +24 for the bubble, which otherwise tucks its
  // tail into the empty space beside Kya)
  const teamRight = team ? kyaSize * 0.7 + Math.ceil(team / 2) * botSize + 8 + 24 / DOCK_SCALE : kyaSize;
  const dockLeft = Math.round(DOCK_LEFT + teamLeft * DOCK_SCALE);
  useLayoutEffect(() => {
    const w = dockEl.current;
    const slot = kyaSlot.current;
    if (!w || !slot) return;
    if (docked === wasDocked.current) {
      // already down: follow the keyboard opening or closing (and the team growing)
      if (docked) Object.assign(w.style, { bottom: `${bottomPx}px`, left: `${dockLeft}px` });
      return;
    }
    wasDocked.current = docked;
    const from = w.getBoundingClientRect();
    if (docked) {
      slot.style.height = `${slot.offsetHeight}px`;
      Object.assign(w.style, { position: "fixed", left: `${dockLeft}px`, bottom: `${bottomPx}px`, zIndex: "21", transformOrigin: "0% 100%", transition: "bottom 0.3s ease, left 0.3s ease" });
    } else {
      Object.assign(w.style, { position: "", left: "", bottom: "", zIndex: "", transition: "" });
      slot.style.height = "";
    }
    w.style.transform = "none";
    const to = w.getBoundingClientRect();
    // from where she is now (even mid-trip), to her new place; the origin is her bottom-left corner
    const dx = from.left - to.left;
    const dy = from.bottom - to.bottom;
    const s0 = from.width / Math.max(1, to.width);
    const end = docked ? DOCK_SCALE : 1;
    trip.current?.stop();
    if (reduced) {
      trip.current = animate(w, { x: 0, y: 0, scale: end }, { duration: 0 });
      return;
    }
    // she drops down (or climbs back up) like a little jump: a spring with a light bounce
    trip.current = animate(
      w,
      { x: [dx, 0], y: [dy, 0], scale: [s0, end] },
      { type: "spring", duration: 1.05, bounce: 0.22 },
    );
  }, [docked, bottomPx, dockLeft, reduced]);
  // the dock covers the bottom of the page: what the browser scrolls into view (the field being
  // typed in) stops above it
  useEffect(() => {
    const html = document.documentElement;
    // no scroll anchoring: when the bubble at the top folds away, the browser would scroll back
    // by as much to keep the code still, which brings Kya's place back into view, so she would
    // climb back up, the bubble unfold, and so on. Without it, the code simply moves up.
    html.style.overflowAnchor = "none";
    const space = DOCK_SPACE + (keyboard > 0 ? 0 : FOOTER_SPACE);
    html.style.scrollPaddingBottom = docked ? `${space}px` : "";
    // the code being typed slides up above little Kya when she lands over it
    const field = document.activeElement;
    if (docked && field instanceof HTMLElement && field.matches("textarea, input")) {
      const r = field.getBoundingClientRect();
      const top = (window.visualViewport?.height ?? window.innerHeight) - space;
      if (r.bottom > top && r.top > 80) window.scrollBy({ top: Math.min(r.bottom - top, r.top - 80), behavior: reduced ? "auto" : "smooth" });
    }
    return () => {
      html.style.scrollPaddingBottom = "";
      html.style.overflowAnchor = "";
    };
  }, [docked, keyboard, reduced]);
  const botMode = (f: Friend) => {
    const a = crewAct.acts[f.name];
    return f.state === "walking" || walk.on || a === "marcher"
      ? "walk"
      : danceMode || a === "danser"
        ? "dance"
        : a === "saluer"
          ? "wave"
          : a === "applaudir"
            ? "clap"
            : "idle";
  };
  const botFacing = (f: Friend): -1 | 0 | 1 => (f.state === "walking" ? (wide ? -1 : 0) : walk.on ? walk.facing : 0);
  const onPodium = crew.filter((f) => f.state !== "new");
  const crewSide = (side: 0 | 1) => (
    <div
      className={`absolute bottom-0 flex items-end ${side === 0 ? "flex-row-reverse" : ""}`}
      style={side === 0 ? { right: "50%", marginRight: kyaSize * 0.2, bottom: kyaSize * 0.05 } : { left: "50%", marginLeft: kyaSize * 0.2, bottom: kyaSize * 0.05 }}
    >
      {onPodium
        .filter((_, i) => i % 2 === (side === 0 ? 1 : 0))
        .map((f, k) => (
          <motion.div
            key={f.name}
            layoutId={`bot-${f.name}`}
            // only re-measured when the team changes: the trip to the bottom of the screen moves
            // the whole group, it must not send each robot flying on its own
            layoutDependency={onPodium.length}
            transition={{ layout: { duration: reduced ? 0 : 1.15, ease: "easeInOut" } }}
            className="relative flex flex-col items-center -mx-0.5"
          >
            {/* what the robot says (r.dire) — bubbles staggered so neighbours don't overlap */}
            <AnimatePresence>
              {crewAct.says[f.name] !== undefined && (
                <motion.span
                  key={crewAct.key}
                  initial={{ opacity: 0, y: 6, scale: 0.8 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute bottom-full whitespace-nowrap rounded-lg px-1.5 py-0.5 text-[10.5px] font-bold max-w-[150px] overflow-hidden text-ellipsis"
                  style={{ background: "var(--paper)", color: "var(--ink)", boxShadow: "var(--shadow)", zIndex: 5 + k, marginBottom: 4 + k * 22 }}
                >
                  {crewAct.says[f.name]}
                </motion.span>
              )}
            </AnimatePresence>
            <motion.div
              key={`${crewAct.key}-${f.name}`}
              style={{ perspective: 300 }}
              animate={
                reduced || !crewAct.acts[f.name]
                  ? {}
                  : crewAct.acts[f.name] === "sauter"
                    ? { y: [0, -botSize * 0.6, 0] }
                    : crewAct.acts[f.name] === "tourner"
                      ? { rotateY: [0, 360] }
                      : crewAct.acts[f.name] === "marcher"
                        ? { x: [0, botSize * 0.35, -botSize * 0.35, 0] }
                        : {}
              }
              transition={{ duration: crewAct.acts[f.name] === "tourner" ? 0.8 : crewAct.acts[f.name] === "marcher" ? 1.1 : 0.5, ease: "easeInOut" }}
            >
              <MiniBot hue={f.hue} size={botSize} mode={botMode(f)} facing={botFacing(f)} reduced={reduced} />
            </motion.div>
          </motion.div>
        ))}
    </div>
  );
  const ink = dark ? "#EAF3FC" : "var(--ink)";

  return (
    <div className="relative min-h-[100dvh] w-full flex flex-col overflow-x-clip" style={{ color: ink }}>
      <Backdrop id={scene.backdrop} reduced={reduced} dir={dir} />
      {/* a soft band of light sweeps across while the camera follows Kya to the next scene */}
      {sweep > 0 && !reduced && (
        <motion.div
          key={sweep}
          aria-hidden="true"
          className="fixed inset-y-0 left-0 w-[60vw] z-[5] pointer-events-none"
          style={{ background: `linear-gradient(90deg, transparent, ${dark ? "rgba(124,196,242,0.16)" : "rgba(255,255,255,0.55)"}, transparent)` }}
          initial={{ x: dir > 0 ? "110vw" : "-70vw" }}
          animate={{ x: dir > 0 ? "-70vw" : "110vw" }}
          transition={{ duration: 1.7, ease: [0.45, 0, 0.25, 1] }}
        />
      )}

      {/* top bar: leave, progress, skip to the end */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-4 md:px-8 pt-4">
        <div className="flex items-center gap-1">
          <AppLink to={exitTo} className="text-[14px] font-semibold no-underline rounded-lg px-2.5 py-1.5" style={{ color: ink, opacity: 0.8 }}>
            ✕ Quitter
          </AppLink>
          <button
            className="text-[17px] rounded-lg px-2 py-1"
            style={{ color: ink, opacity: 0.8 }}
            onClick={() => setSoundOn(!soundOn)}
            aria-pressed={soundOn}
            aria-label={soundOn ? "Couper le son" : "Activer le son"}
            title={soundOn ? "Couper le son" : "Activer le son"}
          >
            {soundOn ? "🔊" : "🔇"}
          </button>
        </div>
        <nav aria-label="Scènes de l'histoire" className="flex items-center gap-1.5">
          {SCENES.map((s, i) => (
            <button
              key={s.id}
              aria-label={`Scène ${i + 1} sur ${SCENES.length}`}
              aria-current={i === sceneIdx ? "step" : undefined}
              disabled={(sleeping && (i === 0 || sceneIdx === 0)) || (i > sceneIdx && locked) || leaving}
              onClick={() => void goScene(i)}
              className="h-2 rounded-full transition-all"
              style={{
                width: i === sceneIdx ? 22 : 8,
                background: i === sceneIdx ? (dark ? "#EAF3FC" : (s.color ?? "var(--accent)")) : dark ? "rgba(234,243,252,0.3)" : "var(--line-strong)",
              }}
            />
          ))}
        </nav>
        {sceneIdx >= first && sceneIdx > 0 && sceneIdx < last ? (
          // skipping never skips the moment you create your own AI
          <button className="text-[13px] font-semibold rounded-lg px-2.5 py-1.5" style={{ color: ink, opacity: locked ? 0.3 : 0.7 }} disabled={locked} onClick={() => void goScene(sceneIdx < secretIdx ? secretIdx : last)}>
            Passer ⏭
          </button>
        ) : (
          <span className="w-[70px]" />
        )}
      </header>

      {/* the stage: Kya + what she says, and the scene's interactive part */}
      <main className="relative z-10 flex-1 flex flex-col md:flex-row items-center justify-center gap-6 md:gap-10 px-4 md:px-8 pt-6 pb-48 md:pb-28 max-w-[1220px] w-full mx-auto">
        <motion.div layout={!reduced && wide} transition={{ type: "spring", stiffness: 140, damping: 22 }} className="flex flex-col items-center text-center shrink-0 w-full md:w-[360px] lg:w-[400px]">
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

          <div ref={kyaSlot} className="relative">
            {/* moonlight on Kya at night, so she doesn't melt into the dark */}
            {dark && (
              <div
                aria-hidden="true"
                className="absolute -inset-[35%] rounded-full pointer-events-none"
                style={{ background: "radial-gradient(circle, rgba(124,196,242,0.3) 0%, rgba(124,196,242,0.08) 40%, transparent 65%)" }}
              />
            )}
            {/* Z z z while she sleeps */}
            {(sleeping && sceneIdx === 0) && !waking && !reduced && (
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
            {/* Kya — and on the podium, her friends — move together: strolls, walking off between
                scenes, hops */}
            {/* on a phone, this layer travels to the bottom of the screen and back (docked) */}
            <div ref={dockEl}>
            <div ref={kyaScope} className="relative">
              <div
                onClick={(sleeping && sceneIdx === 0) ? wake : undefined}
                className={(sleeping && sceneIdx === 0) ? "cursor-pointer" : ""}
                role={(sleeping && sceneIdx === 0) ? "button" : undefined}
                aria-label={(sleeping && sceneIdx === 0) ? "Réveiller Kya" : undefined}
              >
                <Mascot
                  mood={mood}
                  size={kyaSize}
                  variant="3d"
                  wander={false}
                  interactive={sceneIdx !== 0}
                  walking={walk.on}
                  facing={walk.facing}
                  talking={talking}
                />
              </div>
              {/* what Kya shows (AFFICHER) while she runs the reader's program */}
              <AnimatePresence>
                {bubble && (
                  <motion.span
                    key={bubble.key}
                    initial={{ opacity: 0, y: 10, scale: 0.7 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="absolute left-1/2 -translate-x-1/2 top-0 z-10 whitespace-nowrap rounded-xl px-3 py-1 font-mono font-bold text-[16px]"
                    style={{ background: "var(--editor-bg)", color: "var(--editor-str)", boxShadow: "var(--shadow-lg)" }}
                  >
                    {bubble.text}
                  </motion.span>
                )}
              </AnimatePresence>
              {/* her robot friends stand on each side of her: they come down with her too */}
              {podium && crewSide(0)}
              {podium && crewSide(1)}
            </div>
            </div>
            {/* the podium of the « classes » scene */}
            <AnimatePresence>
              {podium && !leaving && (
                <motion.div
                  aria-hidden="true"
                  initial={{ opacity: 0, scaleX: 0.4 }}
                  animate={{ opacity: 1, scaleX: 1 }}
                  exit={{ opacity: 0, scaleX: 0.4 }}
                  transition={{ duration: 0.5 }}
                  className="absolute left-1/2 -translate-x-1/2 rounded-[50%] pointer-events-none"
                  style={{
                    bottom: kyaSize * 0.02,
                    width: kyaSize * 1.9,
                    height: kyaSize * 0.16,
                    zIndex: -1,
                    background: "radial-gradient(ellipse at 50% 35%, color-mix(in srgb, var(--part-avance) 38%, var(--paper)) 0%, color-mix(in srgb, var(--part-avance) 22%, transparent) 60%, transparent 72%)",
                  }}
                />
              )}
            </AnimatePresence>
          </div>

          {/* what Kya says (hidden while she walks to the next scene). On a phone, while she is
              down at the bottom (with her own bubble there), it folds away so the code moves up,
              and unfolds when she climbs back */}
          <motion.div
            initial={false}
            // (the padding leaves room for the tail and the shadow, which overflow-hidden would cut)
            animate={docked ? { height: 0, opacity: 0, paddingTop: 0, paddingBottom: 0, marginBottom: 0 } : { height: "auto", opacity: 1, paddingTop: 10, paddingBottom: 20, marginBottom: -20 }}
            transition={reduced ? { duration: 0 } : { duration: 0.45, ease: [0.4, 0, 0.2, 1] }}
            className="w-full max-w-[460px] overflow-hidden px-3 -mx-3 mt-0.5"
            style={{ boxSizing: "content-box" }}
          >
          <motion.div
            animate={{ opacity: leaving ? 0 : 1, y: leaving ? 10 : 0 }}
            transition={{ duration: leaving ? 0.25 : 0.4 }}
            onClick={hurry}
            className="relative w-full min-h-[96px] rounded-2xl px-5 py-4 text-left cursor-pointer"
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
          </motion.div>
          </motion.div>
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
              className="w-full min-w-0 md:flex-1 md:max-w-[660px]"
              style={{ color: "var(--ink)" }}
            >
              <Widget api={api} />
            </motion.div>
          )}
        </AnimatePresence>
        {/* while the bubble at the top is folded, the page keeps its length: otherwise, at the end
            of a short page, the browser scrolls back up and Kya climbs back up at once */}
        <div aria-hidden="true" className="w-full shrink-0 md:hidden" style={{ height: docked ? 190 : 0 }} />
      </main>

      {/* bottom navigation, always in reach on a phone */}
      <footer
        className="sticky bottom-0 z-10 flex items-center justify-center gap-3 px-4 pt-6 pb-4 md:[background:none]!"
        style={{ background: dark ? "linear-gradient(to top, rgba(5,20,36,0.92) 55%, transparent)" : "linear-gradient(to top, var(--bg) 55%, transparent)" }}
      >
        {(sleeping && sceneIdx === 0) ? (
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
            {sceneIdx > first && (
              <button className="btn-ghost" onClick={prev} style={{ background: "var(--paper)" }} aria-label="Scène précédente">
                ←
              </button>
            )}
            {sceneIdx < last && (
              <button
                className={locked ? "btn-ghost" : "btn-primary"}
                onClick={next}
                disabled={locked}
                title={locked ? "Attends que Kya ait fini de parler" : undefined}
                style={locked ? { background: "var(--paper)", opacity: 0.6, cursor: "not-allowed" } : undefined}
              >
                {locked && !leaving ? "Kya parle…" : "Suivant →"}
              </button>
            )}
          </>
        )}
      </footer>

      <KyaDock
        show={docked}
        text={line?.text}
        narrator={line?.narrator}
        lineKey={lineKey}
        typed={lineDone || instant}
        left={dockLeft + teamRight * DOCK_SCALE}
        dark={dark}
        accent={scene.color}
        keyboard={keyboard}
        reduced={reduced}
        onTap={hurry}
      />

      <Confetti token={confetti} />
    </div>
  );
}
