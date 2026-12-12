"use client";

import { useEffect, useMemo, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { PHASE_ORDER, CURRICULUM } from "@/lib/curriculum";
import { completedCount, totalExerciseCount, phaseProgress, BADGES, badgeTitle } from "@/lib/progress";
import { PART_META } from "@/lib/partMeta";
import { Mascot } from "./Mascot";
import { Typewriter } from "./kyaStory/Typewriter";
import type { MascotMood } from "@/lib/types";
import { AutonomyCharts, VerdictCard } from "./stats/AutonomyCharts";
import { autonomyVerdict, chapterWork, mishkaReview, type ChapterRef } from "@/lib/autonomy";
import { accord } from "@/lib/genre";
import { mishkaSayReview } from "@/lib/mishkaSay";

/*
 * Mes statistiques. Tout vient de la vraie progression enregistrée (l'ancienne courbe « dans le
 * temps » était inventée : l'app ne garde pas de dates par exercice). Les chiffres défilent
 * jusqu'à leur valeur, l'anneau se remplit, Kya commente, et chaque exercice réussi allume une case
 * de la mosaïque. Mouvement réduit : tout est affiché directement.
 */

/** Un nombre qui défile de 0 jusqu'à sa valeur (ou s'affiche tout de suite en mouvement réduit). */
export function CountUp({ to, delay = 0, suffix = "" }: { to: number; delay?: number; suffix?: string }) {
  const reduced = !!useReducedMotion();
  const value = useMotionValue(reduced ? to : 0);
  const shown = useTransform(value, (v) => `${Math.round(v)}${suffix}`);
  useEffect(() => {
    if (reduced) {
      value.set(to);
      return;
    }
    const run = animate(value, to, { duration: Math.min(1.6, 0.5 + to * 0.03), delay, ease: [0.16, 1, 0.3, 1] });
    return () => run.stop();
  }, [to, delay, reduced, value]);
  return <motion.span>{shown}</motion.span>;
}

/** Ce que Kya dit en voyant ta progression. */
function kyaLine(done: number, pct: number, streak: number): { text: string; mood: MascotMood } {
  if (done === 0) return { text: "Ta mosaïque est encore toute grise. Un premier exercice, et la première case s’allume !", mood: "wave" };
  if (pct >= 100) return { text: "Tout le parcours, de A à Z ! Je n’ai plus rien à t’apprendre… enfin, presque. 🏆", mood: "victory" };
  if (streak >= 3) return { text: `${streak} jours de suite ! C’est la régularité qui fait les vrais codeurs.`, mood: "celebrate" };
  if (pct >= 75) return { text: "La ligne d’arrivée est en vue. On ne lâche rien !", mood: "victory" };
  if (pct >= 50) return { text: "Plus de la moitié du parcours ! Je suis fière de toi.", mood: "celebrate" };
  if (pct >= 25) return { text: `Déjà ${done} exercices réussis. Regarde ta mosaïque se remplir !`, mood: "clap" };
  return { text: `${done === 1 ? "Un exercice réussi" : `${done} exercices réussis`} : c’est parti, et c’est bien parti !`, mood: "happy" };
}

const card = "rounded-(--radius) border";
const cardStyle = { background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow)" };

export function StatsPage() {
  const reduced = !!useReducedMotion();
  const completed = useAppStore((s) => s.completed);
  const earnedBadges = useAppStore((s) => s.earnedBadges);
  const streak = useAppStore((s) => s.streak);
  const bestStreak = useAppStore((s) => s.bestStreak);
  const passAttempts = useAppStore((s) => s.passAttempts);
  const failedAttempts = useAppStore((s) => s.failedAttempts);
  const usedSolution = useAppStore((s) => s.usedSolution);
  const gender = useAppStore((s) => s.gender);

  const total = totalExerciseCount();
  const done = completedCount(completed);
  const pct = total ? Math.round((done / total) * 100) : 0;
  const badgeCount = BADGES.filter((b) => earnedBadges[b.id]).length;

  const line = kyaLine(done, pct, streak);
  const [said, setSaid] = useState(false);

  // « Ta façon de travailler » : seulement ce que l'app sait vraiment.
  const doneIds = Object.keys(completed).filter((id) => completed[id]);
  const firstTry = doneIds.filter((id) => passAttempts[id] === 0 && !usedSolution[id]).length;
  const misses = Object.values(failedAttempts).reduce((n, v) => n + (v || 0), 0);
  const solutions = Object.values(usedSolution).filter(Boolean).length;

  // L'évolution, chapitre par chapitre (ordre du parcours)
  const usedPaste = useAppStore((s) => s.usedPaste);
  const name = useAppStore((s) => s.name);
  const chapters = useMemo(() => {
    const list: (ChapterRef & { num: number })[] = [];
    for (const pid of PHASE_ORDER) for (const c of CURRICULUM[pid].chapters) list.push({ id: c.id, title: c.title, exerciseIds: c.exercises.map((e) => e.id), num: list.length + 1 });
    return list;
  }, []);
  const work = useMemo(() => {
    const rows = chapterWork(chapters, { completed, passAttempts, failedAttempts, usedSolution, usedPaste: usedPaste ?? {} });
    return rows.map((r) => ({ ...r, num: chapters.find((c) => c.id === r.id)!.num }));
  }, [chapters, completed, passAttempts, failedAttempts, usedSolution, usedPaste]);
  const verdict = useMemo(() => autonomyVerdict(work), [work]);

  // Mishka vient donner son avis sur l'ensemble, une fois les graphiques dessinés
  useEffect(() => {
    const lines = mishkaReview(work, verdict, { name, gender });
    const mood = verdict.kind === "progress" ? "cheer" : verdict.kind === "steady" ? "clap" : verdict.kind === "effort" ? "talk" : "wave";
    const t = window.setTimeout(() => mishkaSayReview({ lines, mood }), reduced ? 800 : 3200);
    return () => window.clearTimeout(t);
    // une seule visite par ouverture de la page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tiles = [
    { icon: "✅", value: done, suffix: "", label: `exercices réussis sur ${total}` },
    { icon: "🏅", value: badgeCount, suffix: "", label: `badges sur ${BADGES.length}` },
    { icon: "🔥", value: streak, suffix: "", label: streak > 1 ? "jours de suite" : "jour de suite", flame: streak > 0 },
    { icon: "🏆", value: bestStreak, suffix: "", label: "meilleure série (jours)" },
  ];

  const R = 54;

  return (
    <div className="max-w-[860px]">
      <h1 className="text-2xl mb-2">Mes statistiques</h1>
      <p className="text-[14.5px] mb-6" style={{ color: "var(--ink-soft)" }}>
        Ta progression, en un coup d&apos;œil.
      </p>

      {/* ── L'anneau du parcours, et Kya qui commente ─────────────────────────── */}
      <motion.section
        initial={reduced ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 24 }}
        className={`${card} mb-6 flex flex-col items-center gap-5 px-5 py-6 sm:flex-row sm:gap-8 sm:px-7`}
        style={cardStyle}
      >
        <div className="relative h-[150px] w-[150px] shrink-0" role="img" aria-label={`${pct} % du parcours terminé`}>
          <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
            <circle cx="70" cy="70" r={R} fill="none" stroke="var(--line)" strokeWidth="12" />
            <motion.circle
              cx="70"
              cy="70"
              r={R}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="12"
              strokeLinecap="round"
              initial={reduced ? false : { pathLength: 0 }}
              animate={{ pathLength: Math.max(pct / 100, 0.001) }}
              transition={{ duration: 1.6, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            />
          </svg>
          {/* a little glow that runs once around the ring */}
          {!reduced && pct > 0 && (
            <motion.div
              aria-hidden="true"
              className="absolute inset-0 rounded-full"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: [0, 0.55, 0], scale: [0.9, 1.08, 1.14] }}
              transition={{ duration: 1.2, delay: 1.6 }}
              style={{ boxShadow: "0 0 0 6px color-mix(in srgb, var(--accent) 35%, transparent)" }}
            />
          )}
          <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
            <span className="font-display text-[34px] font-bold leading-none" style={{ color: "var(--ink)" }}>
              <CountUp to={pct} delay={0.2} suffix="%" />
            </span>
            <span className="mt-1 text-[11.5px]" style={{ color: "var(--ink-faint)" }}>
              du parcours
            </span>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 items-end gap-3">
          <div className="shrink-0">
            <Mascot mood={said ? line.mood : "happy"} size={112} talking={!said} wander={false} />
          </div>
          <p
            className="font-display relative m-0 mb-6 min-h-[3.2em] flex-1 rounded-2xl px-4 py-3 text-[15.5px] leading-snug"
            style={{ background: "var(--bg)", border: "1px solid var(--line)" }}
          >
            <span aria-hidden="true">
              <Typewriter text={line.text} instant={reduced} onDone={() => setSaid(true)} />
            </span>
            <span className="sr-only">{line.text}</span>
          </p>
        </div>
      </motion.section>

      {/* ── Les chiffres ─────────────────────────────────────────────────────── */}
      <div className="mb-6 grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        {tiles.map((t, i) => (
          <motion.div
            key={t.label}
            initial={reduced ? false : { opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            whileHover={reduced ? undefined : { y: -4 }}
            transition={{ type: "spring", stiffness: 260, damping: 20, delay: reduced ? 0 : 0.25 + i * 0.08 }}
            className={`${card} px-4 py-4`}
            style={cardStyle}
          >
            <motion.div
              className="mb-1.5 inline-block text-2xl"
              animate={reduced ? undefined : t.flame ? { scale: [1, 1.15, 0.96, 1.08, 1], rotate: [0, -4, 3, -2, 0] } : { y: [0, -3, 0] }}
              transition={{ duration: t.flame ? 1.4 : 2.6, repeat: Infinity, delay: i * 0.3, ease: "easeInOut" }}
              aria-hidden="true"
            >
              {t.icon}
            </motion.div>
            <div className="font-display text-[26px] font-bold leading-tight">
              <CountUp to={t.value} delay={0.3 + i * 0.08} suffix={t.suffix} />
            </div>
            <div className="mt-0.5 text-xs" style={{ color: "var(--ink-faint)" }}>
              {t.label}
            </div>
          </motion.div>
        ))}
      </div>

      {/* ── Par partie ───────────────────────────────────────────────────────── */}
      <section className={`${card} mb-6 px-5 py-5 sm:px-6`} style={cardStyle}>
        <h2 className="mb-4 text-lg font-semibold">Par partie</h2>
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {PHASE_ORDER.map((pid, i) => {
            const phase = CURRICULUM[pid];
            const meta = PART_META[pid];
            const p = phaseProgress(phase, completed);
            return (
              <li key={pid}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[14px]">
                  <span className="min-w-0 truncate font-semibold">
                    <span aria-hidden="true" className="mr-1.5">
                      {meta?.icon}
                    </span>
                    {phase.label} · {phase.shortLabel}
                  </span>
                  <span className="shrink-0 font-mono text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
                    <CountUp to={p.done} delay={0.4 + i * 0.12} /> / {p.total}
                  </span>
                </div>
                <div
                  className="h-3 overflow-hidden rounded-full"
                  style={{ background: meta?.soft ?? "var(--line)" }}
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={p.pct}
                  aria-label={`${phase.label} : ${p.pct} %`}
                >
                  <motion.div
                    className="relative h-full overflow-hidden rounded-full"
                    style={{ background: meta?.color ?? "var(--accent)" }}
                    initial={reduced ? false : { width: "0%" }}
                    animate={{ width: `${p.pct}%` }}
                    transition={{ type: "spring", stiffness: 60, damping: 16, delay: reduced ? 0 : 0.4 + i * 0.12 }}
                  >
                    {/* a shine that sweeps along the bar now and then */}
                    {!reduced && p.pct > 0 && (
                      <motion.span
                        aria-hidden="true"
                        className="absolute inset-y-0 w-10"
                        style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,.55), transparent)" }}
                        initial={{ left: "-40px" }}
                        animate={{ left: ["-40px", "110%"] }}
                        transition={{ duration: 1.3, delay: 1.6 + i * 0.25, repeat: Infinity, repeatDelay: 5 }}
                      />
                    )}
                  </motion.div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ── La mosaïque : une case par exercice, allumée quand il est réussi ──── */}
      <section className={`${card} mb-6 px-5 py-5 sm:px-6`} style={cardStyle}>
        <h2 className="mb-1 text-lg font-semibold">Ta mosaïque</h2>
        <p className="mb-4 text-[13px]" style={{ color: "var(--ink-soft)" }}>
          Une case par exercice, rangées par chapitre. Chaque réussite en allume une.
        </p>
        <div className="flex flex-col gap-3">
          {PHASE_ORDER.map((pid, pi) => {
            const phase = CURRICULUM[pid];
            const meta = PART_META[pid];
            let n = 0;
            return (
              <div key={pid} className="flex items-start gap-3">
                <span className="w-6 shrink-0 pt-px text-center text-[15px]" title={phase.label} aria-hidden="true">
                  {meta?.icon}
                </span>
                <div className="flex flex-wrap gap-x-3 gap-y-1.5" aria-label={phase.label}>
                  {phase.chapters.map((ch) => (
                    <div key={ch.id} className="flex gap-1" title={ch.title}>
                      {ch.exercises.map((ex) => {
                        const on = !!completed[ex.id];
                        const k = n++;
                        return (
                          <motion.span
                            key={ex.id}
                            title={`${ex.title}${on ? " ✓" : ""}`}
                            className="block h-3.5 w-3.5 rounded-[4px]"
                            style={{
                              background: on ? meta?.color ?? "var(--accent)" : "var(--line)",
                              boxShadow: on ? `0 0 8px color-mix(in srgb, ${meta?.color ?? "var(--accent)"} 45%, transparent)` : "none",
                            }}
                            initial={reduced ? false : on ? { scale: 0, rotate: -45 } : { opacity: 0 }}
                            animate={{ scale: 1, rotate: 0, opacity: 1 }}
                            whileHover={reduced ? undefined : { scale: 1.45 }}
                            transition={{
                              type: "spring",
                              stiffness: 500,
                              damping: 18,
                              delay: reduced ? 0 : 0.5 + pi * 0.15 + Math.min(k * 0.02, 0.9),
                            }}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── L'évolution de ta façon de travailler, et le verdict ─────────────── */}
      <section className={`${card} mb-6 px-5 py-5 sm:px-6`} style={cardStyle}>
        <h2 className="mb-1 text-lg font-semibold">Est-ce que tu progresses par toi-même ?</h2>
        <p className="mb-5 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
          L’objectif : réussir de plus en plus sans indice ni solution. Chaque point est un chapitre, dans l’ordre du parcours
          (touche ou survole un chapitre pour le détail).
        </p>
        {work.length ? (
          <div className="flex flex-col gap-6">
            <VerdictCard
              verdict={verdict}
              title={verdict.kind === "steady" ? `Tu restes ${accord(gender, "régulier", "régulière", "régulier·e")}` : undefined}
            />
            <AutonomyCharts rows={work} verdict={verdict} />
          </div>
        ) : (
          <p className="m-0 text-[14px]" style={{ color: "var(--ink-faint)" }}>
            Réussis ton premier exercice, et tes courbes commenceront à se dessiner ici.
          </p>
        )}
      </section>

      {/* ── Ta façon de travailler, et tes badges ────────────────────────────── */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className={`${card} px-5 py-5 sm:px-6`} style={cardStyle}>
          <h2 className="mb-4 text-lg font-semibold">Ta façon de travailler</h2>
          <ul className="m-0 flex list-none flex-col gap-3.5 p-0 text-[14px]">
            <li className="flex items-center gap-3">
              <span className="text-xl" aria-hidden="true">🎯</span>
              <span className="flex-1">Réussis du premier coup</span>
              <b className="font-display text-[20px]"><CountUp to={firstTry} delay={0.6} /></b>
            </li>
            <li className="flex items-center gap-3">
              <span className="text-xl" aria-hidden="true">💪</span>
              <span className="flex-1">
                Essais ratés <span style={{ color: "var(--ink-faint)" }}>(c’est comme ça qu’on apprend)</span>
              </span>
              <b className="font-display text-[20px]"><CountUp to={misses} delay={0.7} /></b>
            </li>
            <li className="flex items-center gap-3">
              <span className="text-xl" aria-hidden="true">🔑</span>
              <span className="flex-1">Solutions consultées</span>
              <b className="font-display text-[20px]"><CountUp to={solutions} delay={0.8} /></b>
            </li>
          </ul>
        </section>

        <section className={`${card} px-5 py-5 sm:px-6`} style={cardStyle}>
          <h2 className="mb-4 text-lg font-semibold">Tes badges</h2>
          <div className="flex flex-wrap gap-2.5">
            {BADGES.map((b, i) => {
              const on = !!earnedBadges[b.id];
              const title = badgeTitle(b, gender);
              return (
                <motion.span
                  key={b.id}
                  title={on ? `${title} : ${b.desc}` : `À gagner — ${b.desc}`}
                  aria-label={on ? `Badge obtenu : ${title}` : `Badge à gagner : ${title}`}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-[22px]"
                  style={{
                    background: on ? "var(--accent-soft)" : "var(--bg)",
                    border: `1px solid ${on ? "var(--accent)" : "var(--line)"}`,
                    filter: on ? "none" : "grayscale(1)",
                    opacity: on ? 1 : 0.4,
                  }}
                  initial={reduced ? false : { scale: 0 }}
                  animate={{ scale: 1 }}
                  whileHover={reduced ? undefined : on ? { scale: 1.18, rotate: -8 } : { scale: 1.08 }}
                  transition={{ type: "spring", stiffness: 420, damping: 16, delay: reduced ? 0 : 0.7 + i * 0.05 }}
                >
                  {b.icon}
                </motion.span>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
