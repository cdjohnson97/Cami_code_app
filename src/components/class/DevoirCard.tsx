"use client";

import Link from "next/link";
import { Card, EmptyState, formatDate } from "@/components/staff/kit";
import { Icon } from "@/components/staff/icons";
import { devoirDeadline, devoirWhen } from "@/lib/devoirs";
import { NoteReply } from "./NoteReply";
import type { Devoir, DevoirExercise } from "./StudentSpace";

// Un devoir (ou un examen) côté élève : quand le rendre, où en est chaque exercice, et les mots du prof.

const DAY = 86_400_000;
const TONE = {
  accent: { background: "var(--accent-soft)", color: "var(--accent)" },
  warn: { background: "var(--warn-soft)", color: "var(--warn)" },
  error: { background: "var(--error-soft)", color: "var(--error)" },
  success: { background: "var(--success-soft)", color: "var(--success)" },
};
const STATUS = {
  passed: { sign: "✓", text: "réussi", color: "var(--success)" },
  started: { sign: "✗", text: "pas encore réussi", color: "var(--warn)" },
  todo: { sign: "–", text: "à faire", color: "var(--ink-soft)" },
};

const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0);

function label(d: Devoir, now: number): { text: string; tone: keyof typeof TONE } {
  if (d.state === "done") return { text: "Fini 🎉", tone: "success" };
  if (d.endAt) {
    const w = devoirWhen(d, now);
    return { text: w.text, tone: w.phase === "closed" ? "error" : "warn" };
  }
  if (!d.dueDate) return { text: "Sans date limite", tone: "accent" };
  const days = Math.round((startOfDay(new Date(d.dueDate).getTime()) - startOfDay(now)) / DAY);
  if (days < 0) return { text: `En retard (${formatDate(d.dueDate)})`, tone: "error" };
  return days === 0 ? { text: "Pour aujourd’hui", tone: "warn" } : days === 1 ? { text: "Pour demain", tone: "warn" } : { text: `Dans ${days} jours`, tone: days <= 3 ? "warn" : "accent" };
}

function ExerciseRow({ e, locked }: { e: DevoirExercise; locked: boolean }) {
  const look = STATUS[e.status ?? "todo"];
  const href = e.href ?? (e.chapterId ? `/chapitre/${e.chapterId}` : null);
  const row = "flex min-h-11 items-center gap-2 rounded-lg px-2 py-1.5 text-[14.5px]";
  const body = (
    <>
      <span className="w-5 flex-none text-center font-bold" style={{ color: look.color }} aria-hidden>{look.sign}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate">{e.title}</span>
        <span className="block truncate text-[12.5px]" style={{ color: "var(--ink-soft)" }}>{e.chapterTitle}</span>
      </span>
      <span className="flex-none text-[12.5px] font-semibold" style={{ color: look.color }}>{look.text}{e.late ? " (en retard)" : ""}</span>
    </>
  );
  return (
    <li>
      {href && !locked ? (
        <Link href={href} className={`${row} no-underline hover:bg-[var(--accent-soft)]`} style={{ color: "var(--ink)" }}>
          {body}
          <Icon name="arrowRight" size={15} />
        </Link>
      ) : (
        <div className={row}>{body}</div>
      )}
      {!!e.comments?.length && (
        <ul className="m-0 mb-1 ml-9 flex list-none flex-col gap-1 p-0">
          {e.comments.map((c) => (
            <li key={c.id} className="rounded-lg border-l-4 px-2.5 py-1.5 text-[13.5px]" style={{ borderColor: "var(--accent)", background: "var(--bg-soft)" }}>
              <b>Ton prof{c.line > 0 ? `, ligne ${c.line}` : ""} :</b> {c.text}
              <NoteReply noteId={c.id} reply={c.reply} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function DevoirCard({ d, now }: { d: Devoir; now: number }) {
  const due = label(d, now);
  // Examen pas encore commencé : on voit l'heure, pas encore les exercices à ouvrir.
  const locked = devoirWhen(d, now).phase === "upcoming";
  const list = d.exercises ?? [];
  const total = d.total ?? list.length;
  const passed = d.passed ?? 0;
  return (
    <Card className="p-4 md:p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <h3 className="m-0 min-w-0 text-[17px] font-semibold">{d.title}</h3>
        <span className="self-start whitespace-nowrap rounded-full px-2.5 py-1 text-[12.5px] font-semibold" style={TONE[due.tone]}>{due.text}</span>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full" style={{ background: "var(--bg-soft)" }} aria-hidden>
          <div className="h-full rounded-full" style={{ width: `${total ? (passed / total) * 100 : 0}%`, background: "var(--success)" }} />
        </div>
        <span className="flex-none text-[13px] tabular-nums" style={{ color: "var(--ink-soft)" }}>{passed} sur {total} réussi{passed > 1 ? "s" : ""}</span>
      </div>
      <ul className="m-0 mt-2 flex list-none flex-col p-0">
        {list.map((e) => <ExerciseRow key={e.id} e={e} locked={locked} />)}
      </ul>
    </Card>
  );
}

/** À finir d'abord (le plus urgent en tête), puis ce qui est fini. */
export function DevoirList({ items, now, empty }: { items: Devoir[]; now: number; empty: { title: string; text: string } }) {
  if (!items.length)
    return (
      <Card>
        <EmptyState title={empty.title} text={empty.text} mood="victory" />
      </Card>
    );
  const { todo, done } = splitDevoirs(items);
  const group = (title: string, list: Devoir[]) =>
    !!list.length && (
      <section className="mb-7">
        <h2 className="m-0 mb-3 text-[16px] font-semibold">{title} ({list.length})</h2>
        <div className="flex flex-col gap-3">{list.map((d) => <DevoirCard key={d.id} d={d} now={now} />)}</div>
      </section>
    );
  return (
    <>
      {group("À finir", todo)}
      {group("Finis", done)}
    </>
  );
}

export function splitDevoirs(items: Devoir[]) {
  const end = (d: Devoir) => devoirDeadline(d.dueDate ? new Date(d.dueDate).getTime() : null, d.endAt ? new Date(d.endAt).getTime() : null) ?? Infinity;
  return { todo: items.filter((d) => d.state !== "done").sort((a, b) => end(a) - end(b) || 0), done: items.filter((d) => d.state === "done") };
}
