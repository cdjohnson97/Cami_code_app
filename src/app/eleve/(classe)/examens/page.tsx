"use client";

import { useEffect } from "react";
import { DevoirList } from "@/components/class/DevoirCard";
import { useStudentSpace } from "@/components/class/StudentSpace";
import { markClassSeen, useClassNews } from "@/components/class/useClassNews";
import { PageHeader } from "@/components/staff/kit";

export default function ExamensPage() {
  const { devoirs, now } = useStudentSpace();
  const exams = devoirs.filter((d) => d.endAt);
  const news = useClassNews(true);
  const has = exams.length > 0;
  useEffect(() => {
    if (news && has) void markClassSeen("devoirs");
  }, [news, has]);
  return (
    <>
      <PageHeader eyebrow="Ma classe" title="Examens" subtitle="Les exercices s’ouvrent à l’heure du début. Réussir après la fin compte « en retard »." mood="think" />
      <DevoirList items={exams} now={now} empty={{ title: "Aucun examen prévu", text: "Ton prof n’a pas programmé d’examen." }} />
    </>
  );
}
