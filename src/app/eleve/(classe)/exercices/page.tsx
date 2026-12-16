"use client";

import Link from "next/link";
import { useStudentSpace, type DevoirExercise } from "@/components/class/StudentSpace";
import { Icon } from "@/components/staff/icons";
import { Card, EmptyState, PageHeader } from "@/components/staff/kit";
import { devoirWhen } from "@/lib/devoirs";

// Les exercices écrits par le ou la prof, une fois chacun, avec le devoir où ils sont.
export default function ExercicesPage() {
  const { devoirs, now } = useStudentSpace();
  const all = new Map<string, DevoirExercise & { devoir: string; locked: boolean }>();
  for (const d of devoirs) for (const e of d.exercises ?? []) if (e.custom && !all.has(e.id)) all.set(e.id, { ...e, devoir: d.title, locked: devoirWhen(d, now).phase === "upcoming" });
  const list = [...all.values()].sort((a, b) => Number(a.status === "passed") - Number(b.status === "passed"));
  return (
    <>
      <PageHeader eyebrow="Ma classe" title="Exercices de ton prof" subtitle="Les exercices que ton prof a écrits pour la classe, avec ses commentaires sur ton travail." mood="coding" />
      {!list.length ? (
        <Card><EmptyState title="Pas encore d’exercice de ton prof" text="Quand ton prof écrit un exercice et le donne à la classe, tu le retrouves ici." /></Card>
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-2">
          {list.map((e) => {
            const done = e.status === "passed";
            const state = e.locked ? "S’ouvre au début de l’examen" : done ? "✓ Réussi" : e.status === "started" ? "Commencé" : "À faire";
            const n = e.comments?.length ?? 0;
            const inner = (
              <Card hover={!e.locked} className="flex h-full items-center gap-3 p-4">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold">{e.title}</span>
                  <span className="block truncate text-[13px]" style={{ color: "var(--ink-soft)" }}>{e.devoir}</span>
                  <span className="mt-1 block text-[13px] font-semibold" style={{ color: done ? "var(--success)" : e.status === "started" ? "var(--warn)" : "var(--accent)" }}>
                    {state}{n > 0 ? `, ${n} commentaire${n > 1 ? "s" : ""} de ton prof` : ""}
                  </span>
                </span>
                {!e.locked && <Icon name="arrowRight" size={17} />}
              </Card>
            );
            return <li key={e.id} className="min-w-0">{e.locked || !e.href ? inner : <Link href={e.href} className="block h-full no-underline" style={{ color: "var(--ink)" }}>{inner}</Link>}</li>;
          })}
        </ul>
      )}
    </>
  );
}
