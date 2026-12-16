"use client";

import { useEffect } from "react";
import { DevoirList } from "@/components/class/DevoirCard";
import { useStudentSpace } from "@/components/class/StudentSpace";
import { markClassSeen, useClassNews } from "@/components/class/useClassNews";
import { PageHeader } from "@/components/staff/kit";

export default function DevoirsPage() {
  const { devoirs, now } = useStudentSpace();
  const news = useClassNews(true);
  useEffect(() => {
    if (news) void markClassSeen("devoirs");
  }, [news]);
  return (
    <>
      <PageHeader eyebrow="Ma classe" title="Devoirs" subtitle="Touche un exercice pour l’ouvrir. Il est rendu tout seul dès qu’il est réussi." mood="coding" />
      <DevoirList items={devoirs.filter((d) => !d.endAt)} now={now} empty={{ title: "Aucun devoir pour l’instant", text: "Profites-en pour avancer dans les cours !" }} />
    </>
  );
}
