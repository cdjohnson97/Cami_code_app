"use client";

import { StudentBell } from "@/components/class/StudentBell";
import { ClassHomeCard } from "@/components/class/ClassHome";
import { VscodePresence } from "./VscodePresence";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { cloudEnabled } from "@/lib/cloud/config";
import { CURRICULUM, PHASE_ORDER } from "@/lib/curriculum";
import { PART_META } from "@/lib/partMeta";
import { BADGES, chapterDone, completedCount, findChapterEntry, isChapterUnlocked, totalExerciseCount } from "@/lib/progress";
import { greeting, nextOutfit, resumePoint, timeAgo, weekActivity } from "@/lib/resume";
import { highlightCode } from "@/lib/highlight";
import { accord } from "@/lib/genre";
import type { Chapter } from "@/lib/types";
import { Mascot } from "./Mascot";
import { AppLink } from "./AppLink";
import { CountUp } from "./CountUp";
import { useWide } from "@/lib/useWide";

/*
 * L'accueil de l'élève qui revient (connecté·e, ou qui a déjà travaillé ici) : plus de texte de
 * présentation, mais son carnet de bord. Un ciel qui suit la vraie heure (soleil le matin, coucher
 * de soleil le soir, étoiles la nuit), Kya qui lui dit où il ou elle s'est arrêté·e, la carte
 * « Reprendre » avec son brouillon, ses chiffres, sa semaine, le parcours en perles, et la
 * prochaine tenue de Kya à gagner. Logique pure dans lib/resume.ts.
 */

const EASE = [0.22, 1, 0.36, 1] as const;
const container: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const rise: Variants = { hidden: { opacity: 0, y: 22 }, show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } } };
const card = "rounded-(--radius) border";
const cardStyle = { background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow)" };

type Period = "matin" | "aprem" | "soir" | "nuit";
const periodOf = (h: number): Period => (h >= 5 && h < 12 ? "matin" : h >= 12 && h < 18 ? "aprem" : h >= 18 && h < 22 ? "soir" : "nuit");
const SKY: Record<Period, { from: string; to: string; body: string; glow: string }> = {
  matin: { from: "#FFC98B", to: "#8FD0FF", body: "#FFB547", glow: "rgba(255,181,71,0.55)" },
  aprem: { from: "#7CC4FF", to: "#4F9BE0", body: "#FFD45C", glow: "rgba(255,212,92,0.55)" },
  soir: { from: "#FF9A76", to: "#7B5BD6", body: "#FF7A45", glow: "rgba(255,122,69,0.55)" },
  nuit: { from: "#1E2A5A", to: "#0B1230", body: "#F2F0E6", glow: "rgba(242,240,230,0.35)" },
};

/** Le texte que Kya tape, lettre par lettre. */
function Typed({ text, reduced }: { text: string; reduced: boolean }) {
  const [n, setN] = useState(reduced ? text.length : 0);
  useEffect(() => {
    if (reduced) return;
    let i = 0;
    const t = window.setInterval(() => {
      i += 1;
      setN(i);
      if (i >= text.length) window.clearInterval(t);
    }, 24);
    return () => window.clearInterval(t);
  }, [text, reduced]);
  return (
    <span>
      {text.slice(0, n)}
      {n < text.length && <span className="inline-block w-[2px] h-[1em] align-[-2px] ml-0.5 animate-pulse" style={{ background: "currentColor" }} />}
    </span>
  );
}

/** Le ciel du moment : dégradé, astre sur son arc, étoiles le soir et la nuit, petits nuages le jour. */
function Sky({ hour, reduced }: { hour: number; reduced: boolean }) {
  const p = periodOf(hour);
  const sky = SKY[p];
  // l'astre parcourt un arc : de 6 h à 20 h pour le soleil, de 20 h à 6 h pour la lune
  const day = hour >= 6 && hour < 20;
  const t = day ? (hour - 6) / 14 : ((hour + 4) % 24) / 10;
  const x = 8 + t * 84;
  const y = 70 - Math.sin(t * Math.PI) * 52;
  const stars = useMemo(() => Array.from({ length: 26 }, (_, i) => ({ x: (i * 37.3) % 100, y: (i * 53.7) % 70, r: 0.6 + ((i * 7) % 5) / 4, d: (i % 7) * 0.45 })), []);
  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
      <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${sky.from} 38%, var(--paper)), color-mix(in srgb, ${sky.to} 34%, var(--paper)))` }} />
      {(p === "soir" || p === "nuit") &&
        stars.map((s, i) => (
          <motion.span
            key={i}
            className="absolute rounded-full"
            style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.r * 2, height: s.r * 2, background: "#fff" }}
            animate={reduced ? { opacity: 0.7 } : { opacity: [0.15, 0.9, 0.15] }}
            transition={reduced ? undefined : { duration: 2.6, repeat: Infinity, delay: s.d, ease: "easeInOut" }}
          />
        ))}
      {(p === "matin" || p === "aprem") &&
        [0, 1].map((k) => (
          <motion.span
            key={k}
            className="absolute rounded-full"
            style={{ top: `${18 + k * 26}%`, width: 120 - k * 30, height: 26 - k * 6, background: "rgba(255,255,255,0.55)", filter: "blur(2px)" }}
            initial={{ left: `${-20 + k * 40}%` }}
            animate={reduced ? undefined : { left: ["-25%", "110%"] }}
            transition={reduced ? undefined : { duration: 60 + k * 25, repeat: Infinity, ease: "linear", delay: -k * 30 }}
          />
        ))}
      <motion.span
        className="absolute rounded-full"
        style={{ left: `${x}%`, top: `${y}%`, width: 46, height: 46, background: sky.body, boxShadow: `0 0 40px 14px ${sky.glow}` }}
        animate={reduced ? undefined : { scale: [1, 1.06, 1] }}
        transition={reduced ? undefined : { duration: 5, repeat: Infinity, ease: "easeInOut" }}
      >
        {!day && <span className="absolute rounded-full" style={{ width: 38, height: 38, left: 14, top: -4, background: `color-mix(in srgb, ${SKY.nuit.to} 70%, var(--paper))` }} />}
      </motion.span>
    </div>
  );
}

/** Enseignant·e ou admin sur le parcours : son espace à un clic, tout en haut de l'accueil. */
function StaffBanner() {
  const role = useAuthStore((u) => u.role);
  if (role !== "teacher" && role !== "admin") return null;
  const teacher = role === "teacher";
  return (
    <motion.a
      variants={rise}
      href={teacher ? "/enseignant" : "/admin"}
      className="flex items-center gap-3 rounded-(--radius) px-4 py-3 no-underline"
      style={{ background: "var(--accent)", color: "var(--accent-ink)" }}
    >
      <span aria-hidden className="text-[22px]">🏫</span>
      <span className="min-w-0 flex-1">
        <b className="block text-[15px]">{teacher ? "Ton espace enseignant" : "L’espace admin"}</b>
        <span className="block text-[13px] opacity-90">{teacher ? "Tes classes en direct, les devoirs, l’activité de tes élèves." : "Le suivi, les classes et les comptes enseignants."}</span>
      </span>
      <span aria-hidden className="text-[18px]">→</span>
    </motion.a>
  );
}

export function HomeDashboard() {
  const reduced = !!useReducedMotion();
  const wide = useWide();
  const s = useAppStore();
  const user = useAuthStore((u) => u.user);
  const authLoading = useAuthStore((u) => u.authLoading);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const hour = new Date(now).getHours();
  const total = totalExerciseCount();
  const done = completedCount(s.completed);
  const pct = total ? Math.round((done / total) * 100) : 0;
  const resume = resumePoint({ completed: s.completed, code: s.code, lastPlace: s.lastPlace });
  const prevTitle = s.lastPlace ? findChapterEntry(s.lastPlace.chapterId)?.chapter.title : null;
  const week = weekActivity(s.completedAt ?? {}, now);
  const weekTotal = week.reduce((a, d) => a + d.count, 0);
  const weekMax = Math.max(1, ...week.map((d) => d.count));
  const reward = nextOutfit(s.completed);
  const badges = Object.values(s.earnedBadges).filter(Boolean).length;
  const meta = PART_META[resume.phase.id];
  const stopped = accord(s.gender, "arrêté", "arrêtée", "arrêté·e");

  // Rien encore commencé (première connexion, ou chapitre seulement ouvert) : « Commencer », pas « Reprendre ».
  const begun = done > 0 || !!resume.draft;
  const brief = resume.exercise.instr.replace(/<pre[\s\S]*?<\/pre>/g, " ").replace(/<br\s*\/?>/g, " ");
  const line = resume.at === null || !begun
    ? `On commence par « ${resume.chapter.title} » ? Je t’accompagne à chaque étape.`
    : resume.moved
      ? `Tu as terminé « ${prevTitle} », bravo ! Direction « ${resume.chapter.title} » ?`
      : resume.draft
        ? `Tu t’étais ${stopped} ${timeAgo(resume.at, now)} sur « ${resume.exercise.title} ». Ton brouillon t’attend !`
        : `La dernière fois (${timeAgo(resume.at, now)}), tu étais sur « ${resume.chapter.title} ». On reprend ?`;
  const draftLines = resume.draft ? resume.draft.split("\n").slice(0, 5) : [];

  return (
    <motion.div initial="hidden" animate="show" variants={container} className="flex flex-col gap-5">
      {/* ---- le ciel du moment, la salutation, Kya ---- */}
      {/* Sur téléphone, la carte prend tout l'écran sous la barre du haut (bord à bord) ; sur ordinateur, une carte. */}
      <motion.section
        variants={rise}
        className={`${card} relative -mx-5 -mt-10 flex flex-col overflow-hidden rounded-none border-x-0 border-t-0 md:mx-0 md:mt-0 md:block md:rounded-(--radius) md:border`}
        style={{ ...cardStyle, minHeight: wide ? 230 : "calc(100svh - var(--cami-topbar, 64px))" }}
      >
        <Sky hour={hour} reduced={reduced} />
        <div className="relative flex flex-1 flex-col gap-1 px-5 pt-8 pb-6 md:flex-row md:items-end md:gap-3 md:px-8 md:pt-7 md:pb-5">
          <div className="min-w-0 flex-1 pb-2">
            <div className="flex items-center gap-3">
              <p className="m-0 text-[13px] font-semibold" style={{ color: "var(--ink-soft)" }}>
                {new Date(now).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
              </p>
              {/* Sur téléphone, la cloche est dans la barre du haut. */}
              {wide && <StudentBell />}
            </div>
            <h1 className="m-0 mt-1 text-[clamp(34px,4.4vw,44px)] leading-[1.05]">
              {greeting(hour)}
              {s.name ? `, ${s.name}` : ""} {periodOf(hour) === "nuit" ? "🌙" : periodOf(hour) === "soir" ? "🌆" : "☀️"}
            </h1>
            <div className="mt-4 max-w-[46ch] rounded-2xl rounded-bl-sm px-4 py-3 text-[15.5px] leading-snug md:mt-3 md:py-2.5 md:text-[15px]" style={{ background: "color-mix(in srgb, var(--paper) 88%, transparent)", border: "1px solid var(--line)" }}>
              <b className="mr-1.5 text-[12px]" style={{ color: "var(--accent)" }}>Kya</b>
              <Typed text={line} reduced={reduced} />
            </div>
          </div>
          <div className="mt-auto flex shrink-0 justify-center md:-mb-2 md:mt-0 md:block">
            <Mascot mood="wave" size={wide ? 132 : 190} lively />
          </div>
          {!wide && (
            <motion.button
              type="button"
              onClick={() => document.getElementById("reprendre")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" })}
              className="mx-auto mt-2 flex flex-col items-center text-[12.5px] font-semibold"
              style={{ color: "var(--ink-soft)" }}
              animate={reduced ? undefined : { y: [0, 6, 0] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
            >
              {begun ? "Reprendre" : "Commencer"}
              <span aria-hidden="true" className="text-[18px] leading-none">⌄</span>
            </motion.button>
          )}
        </div>
      </motion.section>

      <StaffBanner />
      <ClassHomeCard />

      <VscodePresence />

      {/* ---- reprendre ---- */}
      <motion.section id="reprendre" variants={rise} className={`${card} relative scroll-mt-20 overflow-hidden`} style={cardStyle}>
        <div className="absolute inset-y-0 left-0 w-1.5" style={{ background: meta.color }} />
        <div className="grid gap-4 p-5 pl-7 md:grid-cols-[1.1fr_1fr] md:items-center">
          <div className="min-w-0">
            <span className="text-[12.5px] font-semibold" style={{ color: meta.color }}>
              {meta.icon} {resume.phase.shortLabel} · {resume.at && begun ? `vu ${timeAgo(resume.at, now)}` : "pour commencer"}
            </span>
            <h2 className="m-0 mt-1 text-[22px] leading-tight">{resume.chapter.title}</h2>
            <p className="m-0 mt-1.5 text-[14.5px]" style={{ color: "var(--ink-soft)" }}>
              Exercice {resume.index + 1} sur {resume.count} : <b style={{ color: "var(--ink)" }}>{resume.exercise.title}</b>
            </p>
            <div className="mt-3 flex gap-1.5" aria-label={`${resume.doneInChapter} exercices sur ${resume.count} réussis dans ce chapitre`}>
              {resume.chapter.exercises.map((x, i) => {
                const ok = !!s.completed[x.id];
                const here = i === resume.index;
                return (
                  <motion.span
                    key={x.id}
                    className="h-2.5 flex-1 rounded-full"
                    style={{ background: ok ? meta.color : here ? `color-mix(in srgb, ${meta.color} 40%, var(--line))` : "var(--line)", maxWidth: 70 }}
                    initial={reduced ? false : { scaleX: 0 }}
                    animate={here && !reduced ? { scaleX: 1, opacity: [1, 0.55, 1] } : { scaleX: 1 }}
                    transition={here && !reduced ? { scaleX: { delay: 0.3 + i * 0.06 }, opacity: { duration: 1.6, repeat: Infinity } } : { delay: 0.3 + i * 0.06 }}
                  />
                );
              })}
            </div>
            <motion.button
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => s.goTo(resume.chapterId)}
              className="btn-primary mt-4"
              style={{ background: meta.color }}
            >
              ▶ {begun ? "Reprendre" : "Commencer"}
            </motion.button>
          </div>
          {draftLines.length > 0 ? (
            <div className="relative overflow-hidden rounded-xl" style={{ background: "var(--editor-bg)" }}>
              <div className="flex items-center gap-1.5 px-3 py-2 text-[11.5px]" style={{ color: "var(--editor-ink-soft)" }}>
                <i className="h-2 w-2 rounded-full bg-[#FF5F57]" />
                <i className="h-2 w-2 rounded-full bg-[#FEBC2E]" />
                <i className="h-2 w-2 rounded-full bg-[#28C840]" />
                <span className="ml-1">ton brouillon</span>
              </div>
              <pre className="m-0 px-3 pb-4 text-[12.5px] leading-[1.6]" style={{ color: "var(--editor-ink)" }}>
                {draftLines.map((l, i) => (
                  <motion.div
                    key={i}
                    initial={reduced ? false : { opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.5 + i * 0.12 }}
                    dangerouslySetInnerHTML={{ __html: highlightCode(l, resume.phase.id === "algo" ? "pseudo" : "python") || " " }}
                  />
                ))}
              </pre>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8" style={{ background: "linear-gradient(transparent, var(--editor-bg))" }} />
            </div>
          ) : (
            <div className="relative rounded-xl border px-4 py-3" style={{ background: `color-mix(in srgb, ${meta.color} 6%, var(--paper))`, borderColor: `color-mix(in srgb, ${meta.color} 22%, var(--line))` }}>
              <span className="mb-1 flex items-center gap-1.5 text-[12px] font-bold" style={{ color: meta.color }}>
                <span aria-hidden="true">🎯</span> Ta mission
              </span>
              <div className="task-brief text-[13.5px] leading-[1.65]" style={{ color: "var(--ink-soft)" }} dangerouslySetInnerHTML={{ __html: brief }} />
            </div>
          )}
        </div>
      </motion.section>

      {/* ---- les chiffres ---- */}
      <motion.section variants={rise} className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { icon: "🔥", value: s.streak, label: s.streak > 1 ? "jours de suite" : "jour de suite", sub: `record : ${s.bestStreak}`, wiggle: true },
          { icon: "✅", value: done, label: done > 1 ? "exercices réussis" : "exercice réussi", sub: `sur ${total}` },
          { icon: "🏅", value: badges, label: badges > 1 ? "badges" : "badge", sub: `sur ${BADGES.length}` },
          { icon: "🧭", value: pct, suffix: " %", label: "du parcours", sub: `${PHASE_ORDER.filter((p) => (CURRICULUM[p].chapters as Chapter[]).every((c) => chapterDone(c, s.completed))).length} partie(s) finie(s)` },
        ].map((t, i) => (
          <div key={i} className={`${card} px-4 py-3.5`} style={cardStyle}>
            <motion.span
              className="inline-block text-[22px]"
              animate={t.wiggle && t.value > 0 && !reduced ? { rotate: [-6, 6, -6], scale: [1, 1.12, 1] } : undefined}
              transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
            >
              {t.icon}
            </motion.span>
            <div className="mt-1 font-display text-[28px] font-bold leading-none">
              <CountUp to={t.value} delay={0.2 + i * 0.1} suffix={t.suffix} />
            </div>
            <div className="mt-1 text-[13px] font-semibold">{t.label}</div>
            <div className="text-[12px]" style={{ color: "var(--ink-faint)" }}>{t.sub}</div>
          </div>
        ))}
      </motion.section>

      <div className="grid gap-5 md:grid-cols-[1.3fr_1fr]">
        {/* ---- la semaine ---- */}
        <motion.section variants={rise} className={`${card} px-5 py-4`} style={cardStyle}>
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="m-0 text-[16px]">Ta semaine</h3>
            <span className="text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
              {weekTotal ? `${weekTotal} exercice${weekTotal > 1 ? "s" : ""} réussi${weekTotal > 1 ? "s" : ""}` : "rien encore cette semaine"}
            </span>
          </div>
          <div className="mt-3 flex h-[110px] items-end gap-2">
            {week.map((d, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                {d.count > 0 && <span className="text-[11px] font-bold" style={{ color: d.today ? "var(--accent)" : "var(--ink-soft)" }}>{d.count}</span>}
                <motion.div
                  className="w-full max-w-[34px] rounded-lg"
                  style={{ background: d.today ? "var(--accent)" : `color-mix(in srgb, var(--accent) ${d.count ? 45 : 12}%, var(--line))`, height: `${Math.max(8, (d.count / weekMax) * 78)}%`, transformOrigin: "bottom" }}
                  initial={reduced ? false : { scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ delay: 0.4 + i * 0.07, type: "spring", stiffness: 180, damping: 18 }}
                />
                <span className="text-[11.5px]" style={{ color: d.today ? "var(--accent)" : "var(--ink-faint)", fontWeight: d.today ? 700 : 400 }}>
                  {d.today ? "auj." : d.label}
                </span>
              </div>
            ))}
          </div>
        </motion.section>

        {/* ---- la prochaine récompense ---- */}
        <motion.section variants={rise} className={`${card} relative overflow-hidden px-5 py-4`} style={cardStyle}>
          <h3 className="m-0 text-[16px]">Prochaine récompense</h3>
          {reward ? (
            <AppLink to="atelier" className="mt-2 flex items-center gap-4 no-underline" style={{ color: "var(--ink)" }}>
              <motion.span
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-[34px]"
                style={{ background: "color-mix(in srgb, var(--accent) 12%, var(--paper))" }}
                animate={reduced ? undefined : { y: [0, -5, 0], rotate: [0, -4, 0] }}
                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
              >
                {reward.emoji}
              </motion.span>
              <span className="min-w-0 flex-1">
                <b className="block text-[15px]">{reward.name} pour Kya</b>
                <span className="block text-[13px]" style={{ color: "var(--ink-soft)" }}>{reward.left}</span>
                <span className="mt-2 block h-2 overflow-hidden rounded-full" style={{ background: "var(--line)" }}>
                  <motion.span
                    className="block h-full rounded-full"
                    style={{ background: "var(--accent)" }}
                    initial={{ width: reduced ? `${reward.progress * 100}%` : 0 }}
                    animate={{ width: `${Math.max(4, reward.progress * 100)}%` }}
                    transition={{ delay: 0.6, duration: 1, ease: EASE }}
                  />
                </span>
              </span>
            </AppLink>
          ) : (
            <p className="m-0 mt-2 text-[14px]">👑 Toutes les tenues de Kya sont à toi. Quel parcours !</p>
          )}
        </motion.section>
      </div>

      {/* ---- le parcours, en perles ---- */}
      <motion.section variants={rise} className={`${card} px-5 py-4`} style={cardStyle}>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="m-0 text-[16px]">Ton parcours</h3>
          <AppLink to="carte" className="text-[13px] font-semibold no-underline" style={{ color: "var(--accent)" }}>🗺️ Voir la carte</AppLink>
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PHASE_ORDER.map((pid, pi) => {
            const phase = CURRICULUM[pid];
            const m = PART_META[pid];
            const chapters = phase.chapters as Chapter[];
            const doneCh = chapters.filter((c) => chapterDone(c, s.completed)).length;
            return (
              <div key={pid}>
                <div className="flex items-center justify-between text-[13px]">
                  <b style={{ color: m.color }}>{m.icon} {phase.shortLabel}</b>
                  <span className="font-mono text-[11.5px]" style={{ color: "var(--ink-faint)" }}>{doneCh}/{chapters.length}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {chapters.map((c, ci) => {
                    const ok = chapterDone(c, s.completed);
                    const open = isChapterUnlocked(c.id, s.completed);
                    const here = c.id === resume.chapterId;
                    const bead = (
                      <motion.span
                        className="relative flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold"
                        style={{
                          background: ok ? m.color : open ? "var(--paper)" : "var(--bg)",
                          border: `2px solid ${ok || open ? m.color : "var(--line)"}`,
                          color: ok ? "#fff" : open ? m.color : "var(--ink-faint)",
                        }}
                        initial={reduced ? false : { scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ delay: 0.5 + pi * 0.15 + ci * 0.04, type: "spring", stiffness: 400, damping: 18 }}
                      >
                        {ok ? "✓" : open ? ci + 1 : "·"}
                        {here && !reduced && (
                          <motion.span
                            className="absolute inset-[-5px] rounded-full"
                            style={{ border: `2px solid ${m.color}` }}
                            animate={{ scale: [1, 1.35], opacity: [0.8, 0] }}
                            transition={{ duration: 1.6, repeat: Infinity }}
                          />
                        )}
                      </motion.span>
                    );
                    return open ? (
                      <AppLink key={c.id} to={c.id} title={c.title} aria-label={`${c.title}${ok ? " (terminé)" : ""}`} className="no-underline">
                        {bead}
                      </AppLink>
                    ) : (
                      <span key={c.id} title={`${c.title} (verrouillé)`}>{bead}</span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </motion.section>

      {cloudEnabled && !authLoading && !user && (
        <motion.div variants={rise} className="flex flex-wrap items-center justify-center gap-3 text-[14px]" style={{ color: "var(--ink-soft)" }}>
          <span>🔐 Ta progression est seulement sur cet appareil.</span>
          <Link href="/login" className="btn-ghost btn-sm no-underline">Se connecter pour la garder</Link>
        </motion.div>
      )}
    </motion.div>
  );
}
