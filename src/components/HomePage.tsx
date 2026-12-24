"use client";

import Link from "next/link";
import { motion, type Variants } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { cloudEnabled } from "@/lib/cloud/config";
import { PART_META } from "@/lib/partMeta";
import { ALL_PARTS, chapterDone, completedCount, firstUnfinishedChapterId, isChapterUnlocked, phaseProgress, totalExerciseCount } from "@/lib/progress";
import { Mascot } from "./Mascot";
import { KyaStage } from "./KyaStage";
import { PartIllustration } from "./PartIllustration";
import { FeaturesSection } from "./FeaturesSection";
import type { Chapter, Phase } from "@/lib/types";
import { accord } from "@/lib/genre";
import { isReturning } from "@/lib/resume";
import { HomeDashboard } from "./HomeDashboard";

const container: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.09 } },
};
const item: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } },
};

export function HomePage() {
  const completed = useAppStore((s) => s.completed);
  const name = useAppStore((s) => s.name);
  const gender = useAppStore((s) => s.gender);
  const goTo = useAppStore((s) => s.goTo);

  const total = totalExerciseCount();
  const done = completedCount(completed);
  const pct = total ? Math.round((done / total) * 100) : 0;
  const started = done > 0;
  const targetId = firstUnfinishedChapterId(completed);
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.authLoading);
  const showSignIn = cloudEnabled && !authLoading && !user;
  const lastPlace = useAppStore((s) => s.lastPlace);

  // Élève qui revient (connecté·e, ou qui a déjà travaillé ici) : son carnet de bord, sans présentation.
  if (isReturning({ signedIn: !!user, done, lastPlace })) return <HomeDashboard />;

  return (
    <div>
      {/* ---- Hero ---- */}
      <motion.div initial="hidden" animate="show" variants={container} className="pt-4 pb-4 flex flex-col items-center text-center">
        {/* Kya walks across the hero and plays with the letters of the name */}
        <motion.div variants={item} className="w-full self-stretch mb-3">
          <KyaStage started={started} />
        </motion.div>

        <motion.span variants={item} className="font-mono text-[12.5px] tracking-wide uppercase font-semibold mb-3.5 inline-block" style={{ color: "var(--accent)" }}>
          ton copilote pour apprendre à coder
        </motion.span>

        <motion.div variants={item} className="max-w-[42ch]">
          <h1 className="text-[clamp(28px,4.2vw,42px)] leading-[1.1]">
            {name ? `Salut ${name}, ${accord(gender, "prêt", "prête", "prêt·e")} à coder ?` : "Apprends à coder, puis apprivoise l'IA"}
          </h1>
          <p className="text-[17.5px] mt-4" style={{ color: "var(--ink-soft)" }}>
            Un parcours simple et ludique, en petites étapes : de la toute première variable jusqu&apos;à construire tes propres mini-intelligences artificielles — pas de jargon, que du concret, à ton rythme.
          </p>
        </motion.div>

        <motion.div variants={item} className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3 flex-wrap">
          <button className="btn-primary" onClick={() => goTo(targetId)}>
            {started ? "Continuer le parcours" : "Commencer l’aventure"} →
          </button>
          <button className="btn-ghost" onClick={() => goTo("carte")}>
            🗺️ Voir la carte du voyage
          </button>
          <button className="btn-ghost" onClick={() => goTo("kya")}>
            🤖 L&apos;histoire de Kya
          </button>
          {/* Seulement si les comptes existent (backend configuré) et que personne n'est connecté. */}
          {showSignIn && (
            <Link href="/login" className="btn-ghost no-underline">
              🔑 Se connecter
            </Link>
          )}
        </motion.div>

        {started && (
          <motion.div
            variants={item}
            className="mt-7 max-w-[440px] w-full rounded-(--radius) border px-5 py-4"
            style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow)" }}
          >
            <div className="flex justify-between text-[13px] mb-3" style={{ color: "var(--ink-soft)" }}>
              <span className="font-semibold">Progression globale</span>
              <span className="font-mono text-xs">{done}/{total} exercices ({pct}%)</span>
            </div>
            <div className="relative h-2.5 rounded-full overflow-visible mb-1" style={{ background: "var(--line)" }}>
              <motion.div
                className="h-full rounded-full"
                style={{ background: "var(--accent)" }}
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.8, ease: "easeOut" }}
              />
              <motion.div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 pointer-events-none"
                style={{ left: `${pct}%` }}
                initial={{ left: 0 }}
                animate={{ left: `${pct}%` }}
                transition={{ duration: 0.8, ease: "easeOut" }}
              >
                <Mascot mood={pct === 100 ? "celebrate" : "happy"} size={28} interactive={false} />
              </motion.div>
            </div>
          </motion.div>
        )}
      </motion.div>

      {/* ---- Roadmap / the 4 parts ---- */}
      <motion.div
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-60px" }}
        variants={container}
        className="mt-14"
      >
        <motion.div variants={item} className="mb-1">
          <span className="text-xs uppercase tracking-wide font-bold" style={{ color: "var(--ink-faint)" }}>Le voyage en {ALL_PARTS.length} parties</span>
        </motion.div>
        <motion.p variants={item} className="text-[15px] max-w-[60ch] mt-1 mb-6" style={{ color: "var(--ink-soft)" }}>
          Les quatre premières parties se débloquent l&apos;une après l&apos;autre. La quatrième n&apos;est plus une leçon de syntaxe : c&apos;est ton premier vrai contact avec l&apos;intelligence artificielle, codée de tes propres mains. Git, SQL, les sites web, les données, les jeux, la protection en ligne, Linux et Docker se suivent quand tu veux, en même temps que le reste.
        </motion.p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {ALL_PARTS.map((phase, i) => {
            const pid = phase.id;
            const meta = PART_META[pid];
            const prog = phaseProgress(phase, completed);
            const phaseUnlocked = phase.chapters.length > 0 && isChapterUnlocked(phase.chapters[0].id, completed);
            const phaseDone = phase.chapters.every((c: Chapter) => chapterDone(c, completed));
            const firstChapterId = phase.chapters[0]?.id;

            return (
              <motion.button
                key={pid}
                variants={item}
                onClick={() => phaseUnlocked && firstChapterId && goTo(firstUnfinishedInPhase(phase, completed) || firstChapterId)}
                whileHover={phaseUnlocked ? { y: -4, scale: 1.01 } : undefined}
                whileTap={phaseUnlocked ? { scale: 0.98 } : undefined}
                disabled={!phaseUnlocked}
                className="text-left rounded-(--radius) border p-5 flex flex-col gap-3 relative overflow-hidden transition-shadow hover:shadow-lg"
                style={{
                  background: "var(--paper)",
                  borderColor: "var(--line)",
                  boxShadow: "var(--shadow)",
                  cursor: phaseUnlocked ? "pointer" : "not-allowed",
                  opacity: phaseUnlocked ? 1 : 0.65,
                }}
              >
                <div className="absolute top-0 left-0 right-0 h-1.5" style={{ background: meta.color }} />
                <div className="flex items-center justify-between">
                  <span
                    className="w-11 h-11 rounded-full flex items-center justify-center text-xl flex-none shadow-sm"
                    style={{ background: meta.soft }}
                  >
                    {phaseDone ? "✓" : meta.icon}
                  </span>
                  <span className="font-mono text-[11px] uppercase tracking-wide font-semibold" style={{ color: "var(--ink-faint)" }}>
                    {phase.label}
                  </span>
                </div>

                {/* Illustration personnifiée animée au centre de la carte */}
                <div className="flex justify-center items-center py-2">
                  <PartIllustration phaseId={pid} size={118} interactive={phaseUnlocked} />
                </div>

                <div>
                  <h3 className="text-lg font-bold" style={{ color: "var(--ink)" }}>{phase.shortLabel}</h3>
                  <p className="text-[13.5px] leading-relaxed mt-1" style={{ color: "var(--ink-soft)" }}>{meta.tagline}</p>
                </div>
                <div className="mt-auto pt-2">
                  {phaseUnlocked ? (
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "var(--line)" }}>
                      <div className="h-full rounded-full" style={{ width: `${prog.pct}%`, background: meta.color }} />
                    </div>
                  ) : (
                    <span className="text-xs font-medium" style={{ color: "var(--ink-faint)" }}>🔒 Se débloque après la partie précédente</span>
                  )}
                  {phaseUnlocked && (
                    <span className="text-xs mt-1.5 block font-mono" style={{ color: "var(--ink-faint)" }}>{prog.done}/{prog.total} {["git", "sql", "html", "data", "jeux", "protection", "linux", "docker"].includes(pid) ? "missions" : "exercices"}</span>
                  )}
                </div>
                <span className="absolute -right-3 -bottom-4 text-[64px] opacity-[0.05] select-none font-bold" aria-hidden="true">{i + 1}</span>
              </motion.button>
            );
          })}
        </div>
        </motion.div>

        <FeaturesSection />
    </div>
  );
}

function firstUnfinishedInPhase(phase: Phase, completed: Record<string, boolean>): string | null {
  const found = phase.chapters.find((c: Chapter) => !chapterDone(c, completed));
  return found ? found.id : phase.chapters[phase.chapters.length - 1]?.id || null;
}
