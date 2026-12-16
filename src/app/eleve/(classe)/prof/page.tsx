"use client";

import { ClassChat } from "@/components/class/ClassChat";
import { useStudentSpace } from "@/components/class/StudentSpace";
import { PageHeader } from "@/components/staff/kit";

export default function ProfPage() {
  const { classe, me } = useStudentSpace();
  return (
    <>
      <PageHeader eyebrow={classe.name} title="Mon prof" subtitle="Une question, un souci ? Ces messages sont seulement entre ton prof et toi." kya={false} />
      <ClassChat classId={classe.id} eleve={me.id} />
    </>
  );
}
