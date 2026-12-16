"use client";

import { ChallengePanel } from "@/components/class/ChallengePanel";
import { useStudentSpace } from "@/components/class/StudentSpace";
import { PageHeader } from "@/components/staff/kit";

export default function DefiPage() {
  const { classe } = useStudentSpace();
  return (
    <>
      <PageHeader eyebrow="Ma classe" title="Défi de la semaine" subtitle="Un exercice pour toute la classe, et un classement." mood="celebrate" />
      <ChallengePanel classId={classe.id} />
    </>
  );
}
