"use client";

import { ClassChat } from "@/components/class/ClassChat";
import { useStudentSpace } from "@/components/class/StudentSpace";
import { PageHeader } from "@/components/staff/kit";

export default function DiscussionPage() {
  const { classe } = useStudentSpace();
  return (
    <>
      <PageHeader eyebrow={classe.name} title="Discussion" subtitle="Toute la classe et ton prof lisent ces messages." kya={false} />
      <ClassChat classId={classe.id} />
    </>
  );
}
