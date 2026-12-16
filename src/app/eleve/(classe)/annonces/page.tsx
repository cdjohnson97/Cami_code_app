"use client";

import { useEffect } from "react";
import { useStudentSpace } from "@/components/class/StudentSpace";
import { markClassSeen, useClassNews } from "@/components/class/useClassNews";
import { Card, EmptyState, PageHeader, formatDate } from "@/components/staff/kit";

export default function AnnoncesPage() {
  const { annonces } = useStudentSpace();
  const news = useClassNews(true);
  useEffect(() => {
    if (news) void markClassSeen("annonces");
  }, [news]);
  return (
    <>
      <PageHeader eyebrow="Ma classe" title="Annonces" subtitle="Les messages de ton prof à toute la classe, du plus récent au plus ancien." mood="wave" />
      {!annonces.length ? (
        <Card><EmptyState title="Pas d’annonce" text="Ton prof n’a encore rien publié." /></Card>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {annonces.map((a) => (
            <li key={a.id}>
              <Card className="p-4 md:p-5">
                <p className="m-0 text-[12.5px]" style={{ color: "var(--ink-soft)" }}>{formatDate(a.createdAt)}</p>
                <h2 className="m-0 mt-0.5 text-[16.5px] font-semibold">{a.title}</h2>
                <p className="m-0 mt-1.5 max-w-[70ch] whitespace-pre-line break-words text-[14.5px]" style={{ color: "var(--ink-soft)" }}>{a.content}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
