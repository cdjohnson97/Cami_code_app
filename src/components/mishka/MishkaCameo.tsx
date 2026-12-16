"use client";

// Mishka comes by (mounted by AppShell, only if her files exist): now and then she walks in at the
// bottom right of the screen to work on her laptop, congratulate the learner, celebrate a chapter,
// or chat with Kya on the home page. When she comes is decided by nextVisit (lib/mishkaVisits.ts);
// what she says by lib/mishkaLines.ts. She never shows while the learner types code, over an open
// dialog, or in Kya's story. Reduced motion or no WebGL: a still picture fades in with her bubble.
import { STORY_VIEWS, type View } from "@/lib/routes";
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { useResolvedTheme } from "@/lib/theme";
import { achievements } from "@/lib/kyaUnlocks";
import { nextVisit, type VisitKind } from "@/lib/mishkaVisits";
import { kyaDialogue, mishkaLine, type LineContext } from "@/lib/mishkaLines";
import { MISHKA_STILL } from "@/lib/mishkaAssets";
import { MISHKA_SAY, type MishkaSay, MISHKA_REVIEW, reviewTimings, type MishkaReview } from "@/lib/mishkaSay";
import { completedCount, findChapterEntry, firstUnfinishedChapterId } from "@/lib/progress";
import { CURRICULUM, PHASE_ORDER } from "@/lib/curriculum";
import { detectWebgl } from "../Mascot";
import type { MishkaMood } from "./Mishka3D";

const Mishka3D = lazy(() => import("./Mishka3D"));
const noSubscribe = () => () => {};

const WALK_MS = 1300;
const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

type Bubble = { who: "mishka" | "kya"; text: string } | null;

const dialogOpen = () =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].some((d) => d.offsetParent !== null || d.getClientRects().length > 0);
const editing = () => document.activeElement?.closest("[data-code-editor]") != null;

export function MishkaCameo({ reduced }: { reduced: boolean }) {
  const on = useAppStore((s) => s.mishkaOn);
  const look = useAppStore((s) => s.mishkaLook);
  const route = useAppStore((s) => s.route);
  const completed = useAppStore((s) => s.completed);
  const celebration = useAppStore((s) => s.lastChapterCelebration);
  const theme = useAppStore((s) => s.theme);
  const dark = useResolvedTheme(theme) === "dark";
  const webgl = useSyncExternalStore(noSubscribe, detectWebgl, () => false);
  const still = reduced || !webgl;

  const [shown, setShown] = useState(false);
  const [mood, setMood] = useState<MishkaMood>("walk");
  const [facing, setFacing] = useState<-1 | 1>(-1);
  const [bubble, setBubble] = useState<Bubble>(null);
  const [kyaAt, setKyaAt] = useState<{ x: number; y: number } | null>(null);
  const [narrow, setNarrow] = useState(false);
  const busy = useRef(false);
  const run = useRef(0); // bumped to cancel a visit
  const lastVisit = useRef<number | null>(null);
  const shownNow = useRef(false);
  const sticky = useRef(false); // a message she was called for: typing does not send her away
  const [reviewing, setReviewing] = useState(false); // her opinion on the stats: a close button
  const reviewingNow = useRef(false);
  useEffect(() => {
    reviewingNow.current = reviewing;
  }, [reviewing]);
  const show = useCallback((v: boolean) => {
    shownNow.current = v;
    setShown(v);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const set = () => setNarrow(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);

  const context = useCallback((): LineContext => {
    const s = useAppStore.getState();
    const entry = findChapterEntry(firstUnfinishedChapterId(s.completed));
    const part = entry ? PHASE_ORDER.findIndex((pid: string) => CURRICULUM[pid] === entry.phase) + 1 : 4;
    return { name: s.name, gender: s.gender, a: achievements(s.completed), part: Math.max(1, part) };
  }, []);

  const cancel = useCallback(() => {
    run.current++;
    busy.current = false;
    sticky.current = false;
    setReviewing(false);
    show(false);
    setBubble(null);
    setKyaAt(null);
  }, [show]);

  const visit = useCallback(
    async (kind: VisitKind) => {
      if (busy.current) return;
      busy.current = true;
      lastVisit.current = Date.now();
      const id = ++run.current;
      const alive = () => run.current === id;
      const ctx = context();
      const say = async (who: "mishka" | "kya", text: string, ms: number) => {
        if (!alive()) return;
        setBubble({ who, text });
        await sleep(ms + text.length * 25);
      };
      setMood("walk");
      setFacing(-1);
      show(true);
      await sleep(still ? 300 : WALK_MS);
      if (!alive()) return;
      if (kind === "work") {
        setMood("typing");
        await say("mishka", mishkaLine("work", ctx, Math.random), 2200);
        setBubble(null);
        await sleep(4500);
      } else if (kind === "congrats" || kind === "chapterDone") {
        setMood(kind === "chapterDone" ? "cheer" : "clap");
        await say("mishka", mishkaLine(kind, ctx, Math.random), 2600);
      } else {
        const kya = document.querySelector("[data-kya-phase]")?.getBoundingClientRect();
        if (kya) setKyaAt({ x: kya.left + kya.width / 2, y: kya.top + kya.height / 3 });
        setMood("wave");
        await sleep(1400);
        for (const line of kyaDialogue(ctx, Math.random)) {
          if (!alive()) return;
          setMood(line.who === "mishka" ? "talk" : "idle");
          await say(line.who, line.text, 1800);
        }
      }
      if (!alive()) return;
      setBubble(null);
      setKyaAt(null);
      setMood("walk");
      setFacing(1);
      show(false);
      await sleep(still ? 300 : WALK_MS);
      if (alive()) busy.current = false;
    },
    [context, still, show],
  );

  // called for (the paste rule…): she comes at once, even over another visit or while typing
  const speak = useCallback(
    async ({ text, stern }: MishkaSay) => {
      const id = ++run.current;
      const alive = () => run.current === id;
      busy.current = true;
      sticky.current = true;
      lastVisit.current = Date.now();
      setKyaAt(null);
      setBubble(null);
      setFacing(-1);
      if (!shownNow.current) {
        setMood("walk");
        show(true);
        await sleep(still ? 300 : WALK_MS);
        if (!alive()) return;
      }
      setMood(stern ? "idle" : "talk");
      setBubble({ who: "mishka", text });
      await sleep(3000 + text.length * 45);
      if (!alive()) return;
      setBubble(null);
      setMood("walk");
      setFacing(1);
      show(false);
      await sleep(still ? 300 : WALK_MS);
      if (alive()) {
        busy.current = false;
        sticky.current = false;
      }
    },
    [still, show],
  );
  // her opinion on the learner's work (stats page): several lines, at least 25 s in all
  const review = useCallback(
    async ({ lines, mood: feeling }: MishkaReview) => {
      if (!useAppStore.getState().mishkaOn || !lines.length) return;
      const id = ++run.current;
      const alive = () => run.current === id;
      busy.current = true;
      sticky.current = true;
      lastVisit.current = Date.now();
      setReviewing(true);
      setKyaAt(null);
      setBubble(null);
      setFacing(-1);
      setMood("walk");
      show(true);
      await sleep(still ? 300 : WALK_MS);
      if (!alive()) return;
      setMood("wave");
      await sleep(900);
      const times = reviewTimings(lines);
      for (let i = 0; i < lines.length; i++) {
        if (!alive()) return;
        setMood(i === lines.length - 1 ? feeling : i % 2 ? "idle" : "talk");
        setBubble({ who: "mishka", text: lines[i] });
        await sleep(times[i]);
      }
      if (!alive()) return;
      setReviewing(false);
      setBubble(null);
      setMood("walk");
      setFacing(1);
      show(false);
      await sleep(still ? 300 : WALK_MS);
      if (alive()) {
        busy.current = false;
        sticky.current = false;
      }
    },
    [still, show],
  );
  useEffect(() => {
    const onReview = (e: Event) => void review((e as CustomEvent<MishkaReview>).detail);
    window.addEventListener(MISHKA_REVIEW, onReview);
    return () => window.removeEventListener(MISHKA_REVIEW, onReview);
  }, [review]);

  useEffect(() => {
    const onSay = (e: Event) => void speak((e as CustomEvent<MishkaSay>).detail);
    window.addEventListener(MISHKA_SAY, onSay);
    return () => window.removeEventListener(MISHKA_SAY, onSay);
  }, [speak]);

  const consider = useCallback(
    (event: "page" | "exerciseDone" | "chapterDone" | "homeIdle", burst = 0) => {
      if (busy.current) return;
      // the sandbox has her already, at work beside Kya (KyaDesk)
      if (event === "page" && useAppStore.getState().route.view === "sandbox") return;
      // the stats page calls her itself, to give her opinion (review)
      if (event === "page" && useAppStore.getState().route.view === "stats") return;
      const kind = nextVisit(
        {
          event,
          view: useAppStore.getState().route.view,
          now: Date.now(),
          lastVisit: lastVisit.current,
          editing: editing(),
          blocked: !useAppStore.getState().mishkaOn || dialogOpen() || !!document.querySelector("[data-professeur]") || document.hidden,
          burst,
        },
        Math.random,
      );
      if (kind) void visit(kind);
    },
    [visit],
  );

  // a new page (a short wait: the page settles, a dialog may open)
  const view = route.view === "chapter" ? `chapter:${route.chapterId}` : route.view;
  useEffect(() => {
    // her opinion on the stats is about that page: she leaves with it
    if (reviewingNow.current && route.view !== "stats") cancel();
    const t = window.setTimeout(() => (STORY_VIEWS.includes(route.view as View) ? cancel() : consider("page")), STORY_VIEWS.includes(route.view as View) ? 0 : 2500);
    return () => window.clearTimeout(t);
  }, [view, route.view, consider, cancel]);

  // an exercise passed (several at once = the account merge, not a success)
  const count = completedCount(completed);
  const prevCount = useRef(count);
  useEffect(() => {
    const burst = count - prevCount.current;
    prevCount.current = count;
    if (burst > 0) {
      const t = window.setTimeout(() => consider("exerciseDone", burst), 1200);
      return () => window.clearTimeout(t);
    }
  }, [count, consider]);

  // a finished chapter: she comes once the celebration dialog is closed
  const token = celebration?.token ?? null;
  const prevToken = useRef(token);
  useEffect(() => {
    if (token === null || token === prevToken.current) return;
    prevToken.current = token;
    let tries = 0;
    const iv = window.setInterval(() => {
      tries++;
      if (!dialogOpen()) {
        window.clearInterval(iv);
        consider("chapterDone");
      } else if (tries > 60) window.clearInterval(iv);
    }, 1000);
    return () => window.clearInterval(iv);
  }, [token, consider]);

  // home: Kya strolls on the word → maybe a chat
  useEffect(() => {
    if (route.view !== "home") return;
    let seen = false;
    const check = () => {
      const phase = document.querySelector("[data-kya-phase]")?.getAttribute("data-kya-phase");
      if (phase === "perch" && !seen) {
        seen = true;
        consider("homeIdle");
      } else if (phase !== "perch") seen = false;
    };
    const mo = new MutationObserver(check);
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-kya-phase"], childList: true });
    return () => mo.disconnect();
  }, [route.view, consider]);

  // switched off, or the learner starts typing: she leaves
  useEffect(() => {
    if (on) return;
    const t = window.setTimeout(cancel, 0);
    return () => window.clearTimeout(t);
  }, [on, cancel]);
  useEffect(() => {
    const leave = () => {
      if (busy.current && !sticky.current && editing()) cancel();
    };
    document.addEventListener("focusin", leave);
    return () => document.removeEventListener("focusin", leave);
  }, [cancel]);
  useEffect(() => () => void run.current++, []);

  const poke = () => {
    if (!busy.current || reviewing) return;
    setMood("wave");
    setBubble({ who: "mishka", text: mishkaLine("poke", context(), Math.random) });
  };

  const size = narrow ? 160 : 260;
  const width = Math.round(size * 0.7);
  const kyaBubble = bubble?.who === "kya" && kyaAt;

  return (
    <>
      <div aria-live="polite" className="sr-only">
        {bubble ? `${bubble.who === "mishka" ? "Mishka" : "Kya"} : ${bubble.text}` : ""}
      </div>
      <AnimatePresence>
        {shown && (
          <motion.div
            key="mishka"
            initial={still ? { opacity: 0 } : { x: width + 40, opacity: 1 }}
            animate={{ x: 0, opacity: 1 }}
            exit={still ? { opacity: 0 } : { x: width + 40 }}
            transition={{ duration: still ? 0.3 : WALK_MS / 1000, ease: "easeInOut" }}
            className="fixed z-40 bottom-3 right-2 md:right-5"
            style={{ width, height: size }}
          >
            <button type="button" onClick={poke} aria-label="Mishka, la créatrice de Kya" className="block h-full w-full cursor-pointer">
              {still ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={MISHKA_STILL} alt="" className="h-full w-full object-contain" />
              ) : (
                <Suspense fallback={null}>
                  <Mishka3D look={look} mood={mood} size={size} reduced={reduced} dark={dark} lookAt={kyaAt} facing={facing} onError={cancel} />
                </Suspense>
              )}
            </button>
            <AnimatePresence>
              {bubble?.who === "mishka" && (
                <motion.p
                  key={bubble.text}
                  aria-hidden={reviewing ? undefined : true}
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute bottom-[78%] right-[70%] m-0 w-[min(290px,66vw)] rounded-2xl rounded-br-sm px-3.5 py-2.5 text-[14px] leading-snug"
                  style={{ background: "var(--paper)", border: "1px solid var(--line)", boxShadow: "var(--shadow)", color: "var(--ink)" }}
                >
                  {bubble.text}
                  {reviewing && (
                    <button
                      type="button"
                      onClick={cancel}
                      aria-label="Fermer : Mishka s’en va"
                      className="pointer-events-auto absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full text-[12px]"
                      style={{ background: "var(--paper)", border: "1px solid var(--line-strong)", color: "var(--ink-soft)" }}
                    >
                      ✕
                    </button>
                  )}
                </motion.p>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {kyaBubble && (
          <motion.p
            key={bubble.text}
            aria-hidden="true"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="fixed z-40 m-0 w-[min(240px,70vw)] -translate-x-1/2 -translate-y-full rounded-2xl px-3.5 py-2.5 text-[14px] leading-snug"
            style={{ left: kyaAt.x, top: Math.max(70, kyaAt.y - 10), background: "var(--accent-soft)", border: "1px solid var(--accent)", color: "var(--ink)" }}
          >
            <strong>Kya :</strong> {bubble.text}
          </motion.p>
        )}
      </AnimatePresence>
    </>
  );
}
