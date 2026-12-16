"use client";

import { useEffect } from "react";
import { useStudentSpace } from "@/components/class/StudentSpace";
import { markClassSeen, useClassNews } from "@/components/class/useClassNews";
import { Card, EmptyState, PageHeader } from "@/components/staff/kit";

export default function BadgesClassePage() {
  const { badges } = useStudentSpace();
  const news = useClassNews(true);
  useEffect(() => {
    if (news) void markClassSeen("badges");
  }, [news]);
  return (
    <>
      <PageHeader eyebrow="Ma classe" title="Badges" subtitle="Ton prof les décerne pour l’entraide, la persévérance, un défi réussi…" mood="victory" />
      {!badges.length ? (
        <Card><EmptyState title="Pas encore de badge" text="Ton prof n’a pas encore créé de badge pour la classe." mood="victory" /></Card>
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
          {[...badges].sort((x, y) => Number(!!y.mine) - Number(!!x.mine)).map((b) => (
            <li key={b.id}>
              <Card className="flex h-full items-center gap-3 p-4">
                <span aria-hidden className="flex h-12 w-12 flex-none items-center justify-center rounded-full text-[26px]" style={{ background: b.mine ? "var(--warn-soft)" : "var(--bg-soft)", filter: b.mine ? undefined : "grayscale(1)", opacity: b.mine ? 1 : 0.6 }}>{b.icon}</span>
                <span className="min-w-0">
                  <span className="block font-semibold">{b.name}</span>
                  <span className="block text-[13px]" style={{ color: "var(--ink-soft)" }}>{b.description}</span>
                  <span className="mt-0.5 block text-[12.5px] font-semibold" style={{ color: b.mine ? "var(--success)" : "var(--ink-soft)" }}>{b.mine ? "✓ Reçu" : "À gagner"}</span>
                </span>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
