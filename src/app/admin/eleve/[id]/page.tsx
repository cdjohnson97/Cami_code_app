import { ObjectId } from "mongodb";
import { notFound } from "next/navigation";
import { collections } from "@/lib/cloud/mongo";
import { exerciseStatus, type ExerciseStatus } from "@/lib/adminStats";
import { highlightCode } from "@/lib/highlight";
import { completedCount, flatChapters, langKeyFor, totalExerciseCount } from "@/lib/progress";
import { PHASE_ORDER, CURRICULUM } from "@/lib/curriculum";
import type { Chapter } from "@/lib/types";
import { checkAdminAccess } from "../../access";
import { Avatar, Message, ProgressBar, Reveal, RolePill, Shell, StatCard, StatGrid, formatDate } from "../../ui";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

const STATUS: Record<ExerciseStatus, { icon: string; label: string; color: string }> = {
  passed: { icon: "✓", label: "Réussi", color: "var(--success)" },
  started: { icon: "✎", label: "Commencé, pas réussi", color: "var(--warn)" },
  todo: { icon: "○", label: "Pas commencé", color: "var(--ink-faint)" },
};

async function loadLearner(id: ObjectId) {
  const { users, progress, preferences } = collections();
  const [user, prog, prefs] = await Promise.all([
    users.findOne({ _id: id }, { projection: { name: 1, email: 1, role: 1 } }),
    progress.findOne({ _id: id }),
    preferences.findOne({ _id: id }, { projection: { name: 1 } }),
  ]);
  return user ? { user, prog, prefs } : null;
}

export default async function LearnerPage({ params }: Props) {
  const access = await checkAdminAccess();
  if (!access.ok) {
    return (
      <Shell>
        <Message text={access.message} />
      </Shell>
    );
  }

  const { id } = await params;
  if (!ObjectId.isValid(id)) notFound();
  const data = await loadLearner(new ObjectId(id)).catch(() => "unreachable" as const);
  if (data === "unreachable") {
    return (
      <Shell back>
        <Message text="Impossible de joindre MongoDB pour le moment." />
      </Shell>
    );
  }
  if (!data) notFound();

  const { user, prog, prefs } = data;
  const total = totalExerciseCount();
  const done = completedCount(prog?.completed || {});
  const pct = total ? Math.round((done / total) * 100) : 0;
  const name = prefs?.name || user.name || "(sans nom)";
  const stuckCount = flatChapters().reduce(
    (n, { chapter }) => n + chapter.exercises.filter((ex) => exerciseStatus(prog, ex) === "started").length,
    0
  );

  const passedWithAid = flatChapters().reduce(
    (n, { chapter }) => n + chapter.exercises.filter((ex) => prog?.usedSolution?.[ex.id] || prog?.usedPaste?.[ex.id]).length,
    0
  );

  return (
    <Shell back>
      <Reveal>
        <div
          className="mb-8 flex flex-col gap-5 rounded-[24px] border p-5 md:flex-row md:items-center md:p-7"
          style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow)" }}
        >
          <Avatar name={name} size={64} id={id} />
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <h1 className="font-display text-[28px] font-semibold leading-tight">{name}</h1>
              <RolePill role={user.role ?? "student"} />
            </div>
            <p className="text-[14px]" style={{ color: "var(--ink-soft)" }}>
              {user.email || "—"} · inscrit·e le {formatDate(user._id.getTimestamp())} · dernière activité {formatDate(prog?.updatedAt)}
            </p>
          </div>
          <ProgressBar pct={pct} width={160} />
        </div>
      </Reveal>

      <StatGrid>
        <StatCard index={0} icon="check" tone="success" label="Exercices réussis" value={done} hint={`sur ${total}`} />
        <StatCard index={1} icon="puzzle" tone={stuckCount ? "warn" : "success"} label="Commencés, pas réussis" value={stuckCount} />
        <StatCard index={2} icon="fire" tone="warn" label="Jours de suite" value={prog?.streak ?? 0} hint={`record ${prog?.bestStreak ?? 0}`} />
        <StatCard index={3} icon="sparkle" tone={passedWithAid ? "error" : "ia"} label="Validés avec aide" value={passedWithAid} hint="solution ou code collé" />
      </StatGrid>

      {PHASE_ORDER.map((pid: string, pi: number) => {
        const phase = CURRICULUM[pid];
        const lang = langKeyFor(pid);
        return (
          <Reveal key={pid} delay={Math.min(pi, 3) * 0.04} className="mb-9">
            <h2 className="mb-3 flex items-baseline gap-2 text-[18px] font-semibold">
              {phase.label}
              <span className="text-[13px] font-medium" style={{ color: "var(--ink-faint)" }}>
                {phase.shortLabel}
              </span>
            </h2>
            <div className="flex flex-col gap-2.5">
              {phase.chapters.map((chapter: Chapter) => {
                const statuses = chapter.exercises.map((ex) => exerciseStatus(prog, ex));
                const passed = statuses.filter((s) => s === "passed").length;
                const untouched = statuses.every((s) => s === "todo");
                const chapterPct = chapter.exercises.length ? Math.round((passed / chapter.exercises.length) * 100) : 0;
                return (
                  <details
                    key={chapter.id}
                    className="group overflow-hidden rounded-[18px] border transition-shadow open:shadow-[var(--shadow)]"
                    style={{ background: "var(--paper)", borderColor: "var(--line)" }}
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-[14px] [&::-webkit-details-marker]:hidden">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="flex h-6 w-6 flex-none items-center justify-center rounded-full text-[11px] transition-transform group-open:rotate-90"
                          style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                        >
                          ▶
                        </span>
                        <span className="truncate font-semibold">{chapter.title}</span>
                      </span>
                      {untouched ? (
                        <span className="flex-none text-[12.5px]" style={{ color: "var(--ink-faint)" }}>
                          Pas encore commencé
                        </span>
                      ) : (
                        <span className="flex flex-none items-center gap-2 text-[12.5px] tabular-nums" style={{ color: "var(--ink-soft)" }}>
                          <span className="hidden h-1.5 w-20 overflow-hidden rounded-full sm:block" style={{ background: "var(--line)" }}>
                            <span className="block h-full rounded-full" style={{ width: `${chapterPct}%`, background: chapterPct === 100 ? "var(--success)" : "var(--accent)" }} />
                          </span>
                          {passed}/{chapter.exercises.length}
                        </span>
                      )}
                    </summary>
                    <ul className="m-0 list-none border-t p-0" style={{ borderColor: "var(--line)" }}>
                      {chapter.exercises.map((ex, i) => {
                        const status = statuses[i];
                        const st = STATUS[status];
                        const failures = prog?.passAttempts?.[ex.id];
                        const usedSol = prog?.usedSolution?.[ex.id];
                        const usedPaste = prog?.usedPaste?.[ex.id];
                        const code = prog?.code?.[ex.id];
                        const isWithAid = !!(usedSol || usedPaste);
                        const label = usedSol ? "Réussi avec la solution" : usedPaste ? "Réussi avec code collé" : st.label;
                        return (
                          <li key={ex.id} className="border-t px-4 py-2.5 text-[13.5px] first:border-t-0" style={{ borderColor: "var(--line)" }}>
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span
                                aria-label={label}
                                title={label}
                                className="flex h-5 w-5 flex-none items-center justify-center rounded-full text-[11px] font-bold"
                                style={{
                                  background: isWithAid ? "var(--warn-soft)" : status === "passed" ? "var(--success-soft)" : status === "started" ? "var(--warn-soft)" : "var(--line)",
                                  color: isWithAid ? "var(--warn)" : st.color,
                                }}
                              >
                                {usedSol ? "S" : usedPaste ? "C" : st.icon}
                              </span>
                              <span style={{ color: status === "todo" ? "var(--ink-faint)" : "var(--ink)" }}>{ex.title}</span>
                              <span className="text-[12px]" style={{ color: isWithAid ? "var(--warn)" : "var(--ink-faint)" }}>
                                {status === "passed"
                                  ? usedSol
                                    ? "validé avec la solution"
                                    : usedPaste
                                      ? "validé avec code collé (presse-papier)"
                                      : typeof failures === "number"
                                        ? failures === 0
                                          ? "réussi du premier coup"
                                          : `réussi après ${failures} essai${failures > 1 ? "s" : ""} raté${failures > 1 ? "s" : ""}`
                                        : "réussi"
                                  : status === "started"
                                    ? "en cours"
                                    : ""}
                              </span>
                            </div>
                            {status !== "todo" && code !== undefined && code !== ex.starter && (
                              <details className="ml-7 mt-2">
                                <summary className="cursor-pointer text-[12px] font-semibold" style={{ color: "var(--accent)" }}>
                                  Voir son code
                                </summary>
                                {/* highlightCode escapes the learner's code (&, <, >) — safe to inject. */}
                                <pre
                                  className="m-0 mt-2 overflow-x-auto whitespace-pre rounded-[12px] px-4 py-3 font-mono text-[12.5px] leading-relaxed"
                                  style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}
                                  dangerouslySetInnerHTML={{ __html: highlightCode(code, lang) }}
                                />
                              </details>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                );
              })}
            </div>
          </Reveal>
        );
      })}
    </Shell>
  );
}
