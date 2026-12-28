"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { ALL_PARTS, MISSION_PARTS, flatChapters, chapterDone, isChapterUnlocked, type FlatEntry } from "@/lib/progress";
import { MAP_ICONS, PHASE_ORDER, CURRICULUM } from "@/lib/curriculum";
import { PART_META } from "@/lib/partMeta";
import { AppLink } from "./AppLink";
import { useLoginGate } from "@/lib/loginGate";
import { Mascot } from "./Mascot";
import { NabembaSketch } from "./NabembaSketch";

/*
 * La carte du voyage : le trajet de Kya, de Brazzaville (la tour Nabemba) à Pointe-Noire (l'océan),
 * comme le chemin de fer Congo-Océan. Chaque chapitre est une gare sur une route qui serpente ; chaque
 * partie du cours a son panneau, à sa couleur. À l'arrivée sur la page, la route déjà parcourue se
 * trace et Kya voyage jusqu'à l'étape en cours (CSS `offset-path` : elle suit la vraie route).
 *
 * Tout est placé en absolu à partir de la largeur mesurée : sur un écran large, la route zigzague et
 * les gares alternent de côté ; sur un écran étroit, elle descend le long du bord gauche.
 * Mouvement réduit : ni tracé ni voyage, Kya est déjà à son étape.
 */

type Row =
  | { kind: "start"; y: number; h: number }
  | { kind: "part"; y: number; h: number; pid: string }
  | { kind: "station"; y: number; h: number; entry: FlatEntry; n: number }
  | { kind: "end"; y: number; h: number };

const EASE: [number, number, number, number] = [0.45, 0.05, 0.35, 1];
const TRAVEL_S = 2.6;

/** Le tracé : des courbes à tangentes verticales entre les points (une route qui serpente). */
function curve(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  let d = `M${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const k = (b.y - a.y) * 0.55;
    d += ` C${a.x.toFixed(1)} ${(a.y + k).toFixed(1)} ${b.x.toFixed(1)} ${(b.y - k).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  return d;
}

export function JourneyMapPage() {
  const completed = useAppStore((s) => s.completed);
  const gate = useLoginGate();
  const reduced = !!useReducedMotion();
  const flat = useMemo(() => flatChapters(), []);

  // Étape « en cours » : le premier chapitre débloqué et pas encore terminé.
  const currentIdx = flat.findIndex((x) => !chapterDone(x.chapter, completed) && isChapterUnlocked(x.chapter.id, completed));
  const allDone = flat.every((x) => chapterDone(x.chapter, completed));
  const doneCount = flat.filter((x) => chapterDone(x.chapter, completed)).length;

  // ── La mise en page, à partir de la largeur ────────────────────────────────────────────────
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const wide = width >= 600;

  const { rows, height } = useMemo(() => {
    const out: Row[] = [];
    let y = 0;
    // (distributive Omit: keeps each kind's own fields)
    type Unplaced = Row extends infer R ? (R extends Row ? Omit<R, "y"> : never) : never;
    const push = (r: Unplaced) => {
      out.push({ ...r, y } as Row);
      y += r.h;
    };
    push({ kind: "start", h: wide ? 170 : 150 });
    let n = 0;
    let lastPid = "";
    for (const entry of flat) {
      if (entry.phase.id !== lastPid) {
        lastPid = entry.phase.id;
        push({ kind: "part", h: 104, pid: entry.phase.id });
      }
      push({ kind: "station", h: wide ? 132 : 122, entry, n: n++ });
    }
    push({ kind: "end", h: 190 });
    return { rows: out, height: y };
  }, [flat, wide]);

  // Où passe la route : le centre de chaque gare, du départ à l'arrivée.
  const xFor = (n: number) => (wide ? (n % 2 === 0 ? width * 0.27 : width * 0.73) : 30 + (n % 2 === 0 ? -5 : 5));
  const points = rows
    .filter((r) => r.kind !== "part")
    .map((r) => ({
      x: r.kind === "station" ? xFor(r.n) : wide ? width / 2 : 30,
      y: r.kind === "start" ? r.y + r.h - 22 : r.kind === "end" ? r.y + 46 : r.y + r.h / 2,
    }));
  // index dans `points` : 0 = départ, 1..N = les gares, N+1 = l'arrivée
  const here = allDone ? points.length - 1 : currentIdx >= 0 ? currentIdx + 1 : 0;
  const road = curve(points);
  const travelled = curve(points.slice(0, here + 1));

  // La longueur parcourue (pour placer Kya sur la route), mesurée sur le tracé lui-même.
  const travelledRef = useRef<SVGPathElement>(null);
  const [travelLen, setTravelLen] = useState(0);
  useLayoutEffect(() => {
    // (un effet de mise en page : mesurer le tracé avant de placer Kya dessus)
    setTravelLen(travelledRef.current?.getTotalLength() ?? 0);
  }, [travelled, width]); // (on a phone the road does not depend on the width: measure again once it is drawn)

  // Kya part du départ, puis voyage (une fois la mesure faite). Mouvement réduit : déjà arrivée.
  const [arrivedYet, setArrived] = useState(false);
  const [goYet, setGo] = useState(false);
  const go = reduced || goYet;
  const arrived = reduced || arrivedYet;
  useEffect(() => {
    if (!travelLen || reduced) return;
    const t1 = window.setTimeout(() => setGo(true), 450);
    const t2 = window.setTimeout(() => setArrived(true), 450 + TRAVEL_S * 1000);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [travelLen, reduced]);

  // L'étape en cours plus bas que l'écran : on l'y amène doucement pendant que Kya voyage.
  // (tout le parcours fini : c'est l'océan, où elle arrive)
  const currentRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!width) return;
    const el = allDone ? endRef.current : currentRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.75) return;
    const id = window.setTimeout(() => el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" }), reduced ? 0 : 700);
    return () => window.clearTimeout(id);
  }, [width, reduced, allDone]);

  const kyaPoint = points[here];

  return (
    <div>
      <h1 className="m-0 mb-2 text-2xl">Carte du voyage</h1>
      <p className="mb-4 text-[14.5px]" style={{ color: "var(--ink-soft)" }}>
        De Brazzaville à Pointe-Noire : une gare par chapitre, et Kya qui voyage avec toi.
      </p>
      {/* où on en est */}
      <div className="mb-6 flex max-w-[460px] items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full" style={{ background: "var(--line)" }}>
          <motion.div
            className="h-full rounded-full"
            style={{ background: "var(--accent)" }}
            initial={reduced ? false : { width: 0 }}
            animate={{ width: `${(doneCount / flat.length) * 100}%` }}
            transition={{ duration: 1.2, delay: 0.3, ease: EASE }}
          />
        </div>
        <span className="shrink-0 font-mono text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
          {doneCount}/{flat.length} gares
        </span>
      </div>

      <div ref={box} className="relative max-w-[820px]" style={{ height: width ? height : 600 }}>
        {width > 0 && (
          <>
            {/* ── La route ─────────────────────────────────────────────────────────── */}
            <svg className="pointer-events-none absolute inset-0" width={width} height={height} aria-hidden="true">
              {/* la chaussée, aux couleurs douces de chaque partie */}
              {points.slice(1).map((p, i) => {
                const row = rows.filter((r) => r.kind !== "part")[i + 1];
                const pid = row.kind === "station" ? row.entry.phase.id : PHASE_ORDER[PHASE_ORDER.length - 1];
                return (
                  <path
                    key={i}
                    d={curve([points[i], p])}
                    fill="none"
                    stroke={PART_META[pid]?.soft ?? "var(--line)"}
                    strokeWidth={wide ? 18 : 14}
                    strokeLinecap="round"
                  />
                );
              })}
              {/* la ligne pointillée au milieu */}
              <path d={road} fill="none" stroke="var(--line-strong)" strokeWidth={2} strokeDasharray="2 9" strokeLinecap="round" />
              {/* le chemin déjà parcouru : il se trace à l'arrivée, au rythme de Kya */}
              <motion.path
                ref={travelledRef}
                d={travelled}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={5}
                strokeLinecap="round"
                initial={reduced ? false : { pathLength: 0 }}
                animate={{ pathLength: go ? 1 : 0 }}
                transition={{ duration: reduced ? 0 : TRAVEL_S, ease: EASE }}
              />
              {/* et une petite lumière qui le parcourt de temps en temps */}
              {!reduced && here > 0 && arrived && (
                <motion.circle
                  r={4}
                  fill="var(--accent)"
                  style={{ offsetPath: `path('${travelled}')`, filter: "drop-shadow(0 0 6px var(--accent))" } as React.CSSProperties}
                  initial={{ offsetDistance: "0%", opacity: 0 }}
                  animate={{ offsetDistance: ["0%", "100%"], opacity: [0, 1, 1, 0] }}
                  transition={{ duration: 3.2, repeat: Infinity, repeatDelay: 2.5, ease: "easeInOut" }}
                />
              )}
            </svg>

            {/* ── Départ : Brazzaville ─────────────────────────────────────────────── */}
            {rows.map((r) =>
              r.kind === "start" ? (
                <div key="start" className="absolute inset-x-0 flex items-end gap-3" style={{ top: r.y, height: r.h - 40, justifyContent: wide ? "center" : "flex-start", paddingLeft: wide ? 0 : 4 }}>
                  <NabembaSketch draw={!reduced} className="h-[96px] w-auto shrink-0" style={{ color: "var(--ink)", opacity: 0.75 }} />
                  <div className="pb-2">
                    <div className="font-display text-[19px] font-semibold leading-tight">Brazzaville</div>
                    <div className="text-[12.5px]" style={{ color: "var(--ink-faint)" }}>
                      le départ, au pied de la tour Nabemba
                    </div>
                  </div>
                </div>
              ) : r.kind === "part" ? (
                <PartSign key={r.pid} y={r.y} h={r.h} pid={r.pid} wide={wide} completed={completed} reduced={reduced} />
              ) : r.kind === "end" ? (
                <Ocean key="end" ref={endRef} y={r.y} h={r.h} wide={wide} reached={allDone} reduced={reduced} />
              ) : null,
            )}

            {/* ── Les gares ────────────────────────────────────────────────────────── */}
            <ol className="m-0 list-none p-0">
              {rows.map((r) => {
                if (r.kind !== "station") return null;
                const x = r.entry;
                const done = chapterDone(x.chapter, completed);
                const unlocked = isChapterUnlocked(x.chapter.id, completed);
                const isCurrent = r.n === currentIdx;
                const meta = PART_META[x.phase.id];
                const passed = x.chapter.exercises.filter((e) => completed[e.id]).length;
                const total = x.chapter.exercises.length;
                const nx = xFor(r.n);
                const cy = r.y + r.h / 2;
                const left = wide ? r.n % 2 === 0 : true; // la gare à gauche de sa carte ?
                const cardW = wide ? Math.min(360, width * 0.5) : width - 73;
                const cardLeft = left ? nx + 38 : nx - 38 - cardW;
                const status = done
                  ? `Terminé · ${total}/${total}`
                  : !unlocked
                    ? "🔒 Verrouillé"
                    : gate.mustSignIn(x.chapter.id)
                      ? "🔐 Connexion requise"
                      : isCurrent
                        ? `En cours · ${passed}/${total} réussi${passed > 1 ? "s" : ""}`
                        : "Disponible";

                const card = (
                  <div
                    className="block rounded-2xl border px-4 py-3 no-underline"
                    style={{
                      background: "var(--paper)",
                      borderColor: isCurrent ? "var(--accent)" : "var(--line)",
                      boxShadow: isCurrent ? "var(--shadow-lg)" : "var(--shadow)",
                      color: "var(--ink)",
                      opacity: unlocked ? 1 : 0.55,
                    }}
                  >
                    <div className="mb-0.5 flex items-center gap-2 text-[11.5px]" style={{ color: "var(--ink-faint)" }}>
                      <span>
                        Gare {r.n + 1} · {x.phase.shortLabel}
                      </span>
                      {isCurrent && (
                        <motion.span
                          className="rounded-full px-2 py-px text-[10.5px] font-semibold"
                          style={{ background: "var(--accent)", color: "var(--accent-ink)" }}
                          animate={reduced ? undefined : { opacity: [1, 0.55, 1] }}
                          transition={{ duration: 1.8, repeat: Infinity }}
                        >
                          Tu es ici
                        </motion.span>
                      )}
                    </div>
                    <div className="truncate text-[15px] font-bold">{x.chapter.title}</div>
                    <div className="mt-1.5 flex items-center gap-2.5">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: meta?.soft ?? "var(--line)" }}>
                        <motion.div
                          className="h-full rounded-full"
                          style={{ background: done ? "var(--success)" : (meta?.color ?? "var(--accent)") }}
                          initial={reduced ? false : { width: 0 }}
                          whileInView={{ width: `${(passed / total) * 100}%` }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.9, delay: 0.25, ease: EASE }}
                        />
                      </div>
                      <span className="shrink-0 text-[12px]" style={{ color: done ? "var(--success-ink)" : isCurrent ? "var(--accent)" : "var(--ink-faint)" }}>
                        {status}
                      </span>
                    </div>
                  </div>
                );

                return (
                  <li key={x.chapter.id} className="absolute" style={{ top: 0, left: 0 }}>
                    {/* la gare */}
                    <motion.div
                      ref={isCurrent ? currentRef : undefined}
                      className="absolute flex h-12 w-12 items-center justify-center rounded-full border-[2.5px] text-[21px] select-none"
                      style={{
                        left: nx - 24,
                        top: cy - 24,
                        borderColor: done ? (meta?.color ?? "var(--success)") : isCurrent ? "var(--accent)" : "var(--line-strong)",
                        background: done ? (meta?.color ?? "var(--success)") : isCurrent ? "var(--accent-soft)" : "var(--paper)",
                        color: done ? "#fff" : "var(--ink)",
                        opacity: unlocked ? 1 : 0.5,
                        zIndex: 2,
                      }}
                      initial={reduced ? false : { scale: 0 }}
                      whileInView={{ scale: 1 }}
                      viewport={{ once: true, margin: "-40px" }}
                      transition={{ type: "spring", stiffness: 420, damping: 17 }}
                      aria-hidden="true"
                    >
                      {done ? "✓" : unlocked ? (MAP_ICONS[x.chapter.id] ?? "📍") : "🔒"}
                      {/* l'étape en cours appelle doucement */}
                      {isCurrent && !reduced && (
                        <motion.span
                          className="absolute inset-[-3px] rounded-full"
                          style={{ border: "2.5px solid var(--accent)" }}
                          animate={{ scale: [1, 1.7], opacity: [0.7, 0] }}
                          transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
                        />
                      )}
                    </motion.div>

                    {/* sa carte : arrive de son côté */}
                    <motion.div
                      className="absolute"
                      style={{ left: cardLeft, top: cy - 44, width: cardW }}
                      initial={reduced ? false : { opacity: 0, x: wide && left ? 26 : -26 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, margin: "-40px" }}
                      transition={{ type: "spring", stiffness: 170, damping: 22 }}
                    >
                      {unlocked ? (
                        <motion.div
                          whileHover={reduced ? undefined : { y: -3, scale: 1.015 }}
                          whileTap={{ scale: reduced ? 1 : 0.985 }}
                          transition={{ type: "spring", stiffness: 400, damping: 25 }}
                        >
                          <AppLink to={x.chapter.id} className="block no-underline" aria-label={`${x.chapter.title} — ${status}`}>
                            {card}
                          </AppLink>
                        </motion.div>
                      ) : (
                        <div aria-disabled="true" style={{ cursor: "not-allowed" }}>
                          {card}
                        </div>
                      )}
                    </motion.div>
                  </li>
                );
              })}
            </ol>

            {/* ── Kya, qui voyage sur la route jusqu'à son étape ───────────────────── */}
            {kyaPoint && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-0 z-10"
                style={
                  {
                    offsetPath: `path('${travelled || `M${kyaPoint.x} ${kyaPoint.y}`}')`,
                    offsetDistance: go ? `${travelLen}px` : "0px",
                    offsetRotate: "0deg",
                    offsetAnchor: "50% 118%",
                    transition: reduced ? "none" : `offset-distance ${TRAVEL_S}s cubic-bezier(${EASE.join(",")})`,
                  } as React.CSSProperties
                }
              >
                <motion.div
                  animate={reduced ? undefined : arrived ? { y: [0, -5, 0] } : { y: [0, -7, 0], rotate: [-4, 4, -4] }}
                  transition={{ duration: arrived ? 2.2 : 0.42, repeat: Infinity, ease: "easeInOut" }}
                >
                  <Mascot mood={!arrived ? "happy" : allDone ? "victory" : "wave"} size={50} interactive={false} />
                </motion.div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Les parties à missions : des lignes à part, à faire à leur tour entre deux étapes du voyage ─────── */}
      {MISSION_PARTS.map((part) => (
      <section key={part.id} className="mt-10 max-w-[820px]" aria-labelledby={`carte-${part.id}`}>
        <h2 id={`carte-${part.id}`} className="m-0 text-[19px]">
          <span aria-hidden="true">{PART_META[part.id].icon}</span> {part.label} · {part.shortLabel}
        </h2>
        <p className="m-0 mb-3 mt-1 text-[14.5px]" style={{ color: "var(--ink-soft)" }}>{PART_META[part.id].tagline} <b className="font-semibold">Elle se fait après : {ALL_PARTS[ALL_PARTS.indexOf(part) - 1].shortLabel}.</b></p>
        <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2">
          {part.chapters.map((c, i) => {
            const open = isChapterUnlocked(c.id, completed);
            const passed = c.exercises.filter((e) => completed[e.id]).length;
            const cls = "block rounded-2xl border px-4 py-3 no-underline";
            const style = { background: "var(--paper)", borderColor: "var(--line)", color: "var(--ink)", opacity: open ? 1 : 0.55 };
            const body = (
              <>
                <b className="block text-[15px]">{i + 1}. {c.title}</b>
                <span className="text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
                  {!open ? "🔒 Verrouillé" : gate.mustSignIn(c.id) ? "🔐 Connexion requise" : passed === c.exercises.length ? "✓ Terminé" : `${passed}/${c.exercises.length} missions`}
                </span>
              </>
            );
            return <li key={c.id}>{open ? <AppLink to={c.id} className={cls} style={style}>{body}</AppLink> : <div className={cls} style={style}>{body}</div>}</li>;
          })}
        </ul>
      </section>
      ))}
    </div>
  );
}

/** Le panneau d'une partie : son icône, son nom, combien de gares sont faites. */
function PartSign({
  y,
  pid,
  wide,
  completed,
  reduced,
}: {
  y: number;
  h: number;
  pid: string;
  wide: boolean;
  completed: Record<string, boolean>;
  reduced: boolean;
}) {
  const phase = CURRICULUM[pid];
  const meta = PART_META[pid];
  const chapters = phase.chapters.length;
  const done = phase.chapters.filter((c) => chapterDone(c, completed)).length;
  return (
    <motion.div
      className="absolute flex items-center gap-3 rounded-2xl border px-4 py-3"
      style={{
        top: y + 18,
        left: wide ? "50%" : 62,
        right: wide ? undefined : 0,
        width: wide ? "min(440px, 70%)" : undefined,
        translateX: wide ? "-50%" : 0,
        background: `color-mix(in srgb, ${meta?.soft ?? "var(--paper)"} 88%, transparent)`,
        borderColor: `color-mix(in srgb, ${meta?.color ?? "var(--line)"} 35%, transparent)`,
        backdropFilter: "blur(4px)",
        zIndex: 3,
      }}
      initial={reduced ? false : { opacity: 0, y: 16, scale: 0.96 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: "-30px" }}
      transition={{ type: "spring", stiffness: 200, damping: 22 }}
    >
      <motion.span
        className="text-[26px]"
        aria-hidden="true"
        animate={reduced ? undefined : { rotate: [0, -8, 8, 0] }}
        transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 3 }}
      >
        {meta?.icon}
      </motion.span>
      <div className="min-w-0 flex-1">
        <div className="font-display text-[16.5px] font-semibold leading-tight" style={{ color: meta?.color }}>
          {phase.label} · {phase.shortLabel}
        </div>
        <div className="truncate text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
          {meta?.tagline}
        </div>
      </div>
      <span className="shrink-0 font-mono text-[12px]" style={{ color: "var(--ink-soft)" }}>
        {done}/{chapters}
      </span>
    </motion.div>
  );
}

/** L'arrivée : Pointe-Noire et l'océan, avec ses vagues. */
function Ocean({
  ref,
  y,
  h,
  wide,
  reached,
  reduced,
}: {
  ref: React.Ref<HTMLDivElement>;
  y: number;
  h: number;
  wide: boolean;
  reached: boolean;
  reduced: boolean;
}) {
  return (
    <div ref={ref} className="absolute inset-x-0 overflow-hidden rounded-3xl" style={{ top: y + 70, height: h - 70 }}>
      <div className="absolute inset-0" style={{ background: "linear-gradient(to bottom, color-mix(in srgb, var(--accent) 10%, transparent), color-mix(in srgb, var(--accent) 26%, transparent))" }} />
      {[0, 1, 2].map((k) => (
        <motion.svg
          key={k}
          aria-hidden="true"
          className="absolute left-0 h-6 w-[200%]"
          style={{ top: 14 + k * 26, opacity: 0.55 - k * 0.12 }}
          viewBox="0 0 400 24"
          preserveAspectRatio="none"
          animate={reduced ? undefined : { x: ["0%", "-50%"] }}
          transition={{ duration: 7 + k * 3, repeat: Infinity, ease: "linear" }}
        >
          <path
            d="M0 12 Q25 2 50 12 T100 12 T150 12 T200 12 T250 12 T300 12 T350 12 T400 12"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </motion.svg>
      ))}
      <div className="absolute inset-x-0 bottom-3 text-center" style={{ paddingLeft: wide ? 0 : 40 }}>
        <div className="font-display text-[19px] font-semibold">🌊 Pointe-Noire</div>
        <div className="text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
          {reached ? "Tu as vu l’océan ! Tout le parcours est fini. 🏆" : "l’océan, au bout du parcours"}
        </div>
      </div>
    </div>
  );
}
