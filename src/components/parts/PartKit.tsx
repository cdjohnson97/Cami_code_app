"use client";

// Ce que les parties « à missions » ont en commun (Git, SQL) : accès, chapitres, leçon, mission, réussite, indices.
import { useState, type ReactNode, type RefObject } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useLoginGate } from "@/lib/loginGate";
import { isChapterUnlocked } from "@/lib/progress";
import type { MascotMood } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import { AppLink } from "../AppLink";
import { LoginWall } from "../LoginWall";
import { Mascot } from "../Mascot";
import { PageSkeleton } from "../PageSkeleton";
import { Unfold } from "../Unfold";
import { card, cardStyle, soft, Text } from "./ui";

export type PartMission = { id: string; title: string; text: string[]; hints: string[]; win: string };
export type PartChapter<M extends PartMission = PartMission> = { id: string; emoji: string; title: string; intro: string[]; real: string; commands: [cmd: string, what: string][]; missions: M[] };
type Done = Record<string, boolean>;

export { card, cardStyle, soft };

const doneIn = (c: PartChapter, completed: Done) => c.missions.filter((m) => completed[m.id]).length;
export const firstIn = <M extends PartMission>(c: PartChapter<M>, completed: Done): M => c.missions.find((m) => !completed[m.id]) ?? c.missions[0];
/** La mission à proposer ensuite : dans le chapitre d'abord, sinon la première du chapitre suivant. */
export function nextIn<M extends PartMission>(chapters: PartChapter<M>[], chapter: PartChapter<M>, mission: M, completed: Done): M | undefined {
  const left = chapter.missions.filter((m) => m !== mission && !completed[m.id]);
  return left.find((m) => chapter.missions.indexOf(m) > chapter.missions.indexOf(mission)) ?? left[0] ?? chapters[chapters.indexOf(chapter) + 1]?.missions[0];
}

/** Comme tout chapitre après le premier, ces parties demandent un compte (sauf hors connexion), et leurs chapitres s'ouvrent l'un après l'autre. */
export function PartGate({ name, chapters, chapterId, children }: { name: string; chapters: PartChapter[]; chapterId?: string; children: (chapterId: string) => ReactNode }) {
  const gate = useLoginGate();
  const completed = useAppStore((s) => s.completed);
  // L'adresse sans chapitre : celui en cours, fixé à l'arrivée (finir sa dernière mission ne doit pas changer de page).
  const [current] = useState(() => chapters.find((c) => doneIn(c, completed) < c.missions.length) ?? chapters[0]);
  const chapter = chapters.find((c) => c.id === chapterId) ?? current;
  if (gate.checking(chapter.id)) return <PageSkeleton view="chapter" />;
  if (gate.mustSignIn(chapter.id)) return <LoginWall chapterTitle={`${name}, ${chapter.title.toLowerCase()}`} />;
  if (!isChapterUnlocked(chapter.id, completed)) {
    const before = chapters.find((c) => doneIn(c, completed) < c.missions.length)!;
    return (
      <div className={`${card} mx-auto my-12 flex max-w-[52ch] flex-col items-center px-8 py-9 text-center`} style={cardStyle}>
        <Mascot mood="think" size={76} />
        <h1 className="m-0 mt-3 text-[21px]">« {chapter.title} » n’est pas encore ouvert</h1>
        <p className="mb-5 mt-2 text-[15px]" style={soft}>Termine d’abord les missions de « {before.title} ».</p>
        <AppLink to={before.id} className="btn-primary no-underline">Y aller</AppLink>
      </div>
    );
  }
  return children(chapter.id);
}

/** Le titre de la partie, sa barre de progression, ses chapitres et la leçon du chapitre ouvert. */
export function PartHeader({ title, subtitle, chapters, chapter }: { title: string; subtitle: string; chapters: PartChapter[]; chapter: PartChapter }) {
  const reduced = !!useReducedMotion();
  const completed = useAppStore((s) => s.completed);
  const count = chapters.reduce((n, c) => n + c.missions.length, 0);
  const total = chapters.reduce((n, c) => n + doneIn(c, completed), 0);
  return (
    <>
      <header>
        <h1 className="m-0 text-[28px] leading-tight">{title}</h1>
        <p className="m-0 mt-1" style={soft}>{subtitle}</p>
        <div className="mt-3 flex items-center gap-3">
          <div role="progressbar" aria-label="Missions réussies" aria-valuenow={total} aria-valuemin={0} aria-valuemax={count} className="h-2 flex-1 overflow-hidden rounded-full" style={{ background: "var(--accent-soft)" }}>
            <motion.div className="h-full w-full origin-left rounded-full" style={{ background: "var(--accent)" }} initial={false} animate={{ scaleX: total / count }} transition={{ duration: reduced ? 0 : 0.5 }} />
          </div>
          <span className="text-[13.5px] font-semibold" style={soft}>{total} / {count} missions</span>
        </div>
      </header>

      <nav aria-label="Chapitres" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {chapters.map((c, i) => {
          const n = doneIn(c, completed);
          const on = c === chapter;
          const unlocked = isChapterUnlocked(c.id, completed);
          const cls = "flex min-h-[58px] flex-col justify-center rounded-[12px] border px-3 py-2 text-left no-underline";
          const style = { ...(on ? { background: "var(--accent-soft)", borderColor: "var(--accent)" } : cardStyle), color: "var(--ink)", opacity: unlocked ? 1 : 0.6 };
          const body = (
            <>
              <span className="text-[14px] font-semibold leading-snug">{i + 1}. {c.title}</span>
              <span className="text-[12.5px]" style={n === c.missions.length ? { color: "var(--success)", fontWeight: 600 } : soft}>
                {!unlocked ? "🔒 Après le chapitre d’avant" : n === c.missions.length ? "✓ Terminé" : `${n} sur ${c.missions.length}`}
              </span>
              {unlocked && (
                <span aria-hidden="true" className="mt-1.5 flex gap-1">
                  {c.missions.map((m) => (
                    <span key={m.id} className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: "var(--line-strong)" }}>
                      <motion.span className="block h-full origin-left rounded-full" style={{ background: "var(--accent)" }} initial={false} animate={{ scaleX: completed[m.id] ? 1 : 0 }} transition={{ duration: reduced ? 0 : 0.6, ease: "easeOut" }} />
                    </span>
                  ))}
                </span>
              )}
            </>
          );
          return unlocked ? (
            <AppLink key={c.id} to={c.id} aria-current={on ? "step" : undefined} className={cls} style={style}>{body}</AppLink>
          ) : (
            <div key={c.id} className={cls} style={style}>{body}</div>
          );
        })}
      </nav>

      <Lesson key={chapter.id} chapter={chapter} startOpen={doneIn(chapter, completed) === 0} />
    </>
  );
}

function Lesson({ chapter, startOpen }: { chapter: PartChapter; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <section className={`${card} p-4 sm:p-5`} style={cardStyle}>
      <button className="flex w-full items-center justify-between gap-3 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
        <h2 className="m-0 text-[19px]"><span aria-hidden="true">{chapter.emoji}</span> {chapter.title}</h2>
        <span className="shrink-0 text-[13.5px] font-semibold" style={{ color: "var(--accent)" }}>{open ? "Replier" : "Lire la leçon"}</span>
      </button>
      <Unfold open={open} className="text-[15.5px] leading-relaxed">
          {chapter.intro.map((t) => <p key={t} className="m-0 mt-3"><Text>{t}</Text></p>)}
          <p className="m-0 mt-3 rounded-[12px] p-3.5" style={{ background: "var(--warn-soft)", color: "var(--warn-ink)" }}><Text>{chapter.real}</Text></p>
          <dl className="m-0 mt-4 grid grid-cols-1 gap-x-4 gap-y-2 text-[14.5px] sm:grid-cols-[auto_1fr]">
            {chapter.commands.map(([c, what]) => (
              <div key={c} className="contents">
                <dt className="sm:max-w-[360px]"><code className="[font-variant-ligatures:none] [overflow-wrap:anywhere]">{c}</code></dt>
                <dd className="m-0 mb-1 sm:mb-0" style={soft}>{what}</dd>
              </div>
            ))}
          </dl>
      </Unfold>
    </section>
  );
}

/** La carte de la mission : les ronds pour changer de mission, le titre, l'énoncé, puis `children`. */
export function MissionCard<M extends PartMission>({ chapter, mission, mood, onPick, children }: { chapter: PartChapter<M>; mission: M; mood: MascotMood; onPick: (m: M) => void; children?: ReactNode }) {
  const completed = useAppStore((s) => s.completed);
  return (
    <section className={`${card} p-4 sm:p-5`} style={cardStyle}>
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {chapter.missions.map((m, i) => (
              <button
                key={m.id}
                onClick={() => onPick(m)}
                aria-current={m === mission ? "step" : undefined}
                aria-label={`Mission ${i + 1} : ${m.title}${completed[m.id] ? " (réussie)" : ""}`}
                className="flex h-9 w-9 items-center justify-center rounded-full border text-[14px] font-bold"
                style={m === mission ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-ink)" } : completed[m.id] ? { background: "var(--success-soft)", borderColor: "transparent", color: "var(--success-ink)" } : { borderColor: "var(--line-strong)" }}
              >
                {completed[m.id] && m !== mission ? "✓" : i + 1}
              </button>
            ))}
          </div>
          <h2 className="m-0 text-[21px] leading-snug">{mission.title}</h2>
        </div>
        <div className="hidden shrink-0 sm:block" aria-hidden="true">
          <Mascot mood={mood} size={72} interactive={false} />
        </div>
      </div>
      {mission.text.map((t) => (
        <p key={t} className="m-0 mt-2 text-[15.5px] leading-relaxed"><Text>{t}</Text></p>
      ))}
      {children}
    </section>
  );
}

/** Le message de réussite. `end` s'affiche quand il n'y a plus de mission après. */
export function Won({ ref, win, end, onNext, onRestart }: { ref: RefObject<HTMLElement | null>; win: string; end: string; onNext?: () => void; onRestart: () => void }) {
  const reduced = !!useReducedMotion();
  return (
    <motion.section
      ref={ref}
      role="status"
      initial={{ opacity: 0, y: reduced ? 0 : 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-(--radius) p-4 sm:p-5"
      style={{ background: "var(--success-soft)", color: "var(--success-ink)" }}
    >
      <h2 className="m-0 text-[18px]" style={{ color: "inherit" }}>Mission réussie !</h2>
      <p className="m-0 mt-1 text-[15px] leading-relaxed"><Text>{win}</Text></p>
      <div className="mt-3 flex flex-wrap gap-2">
        {onNext ? <button className="btn-primary" onClick={onNext}>Mission suivante</button> : <p className="m-0 font-semibold">{end}</p>}
        <button className="btn-ghost" style={{ color: "inherit" }} onClick={onRestart}>Refaire celle-ci</button>
      </div>
    </motion.section>
  );
}

/** Les indices un par un, puis la solution : elle est visible quand `shown` dépasse le nombre d'indices. */
export function Hints({ hints, shown, solution, onMore, children }: { hints: string[]; shown: number; solution: ReactNode; onMore: () => void; children?: ReactNode }) {
  return (
    <section className="flex flex-wrap items-center gap-2">
      {shown <= hints.length && (
        <button className="btn-ghost" onClick={onMore}>{shown === hints.length ? "Voir une solution" : shown ? "Un autre indice" : "Donne-moi un indice"}</button>
      )}
      {children}
      {shown > 0 && (
        <ol className="m-0 mt-1 grid w-full gap-2 pl-5 text-[14.5px] leading-relaxed">
          {hints.slice(0, shown).map((h) => <li key={h}><Text>{h}</Text></li>)}
        </ol>
      )}
      {shown > hints.length && (
        <pre className="m-0 w-full whitespace-pre-wrap rounded-[12px] p-3.5 font-mono text-[13.5px] leading-relaxed [font-variant-ligatures:none] [overflow-wrap:anywhere]" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}>{solution}</pre>
      )}
    </section>
  );
}
