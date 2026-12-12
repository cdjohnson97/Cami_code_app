"use client";

import { Shell } from "@/components/staff/kit";
import { StaffSettings } from "@/components/staff/StaffSettings";

export default function TeacherSettingsPage() {
  return (
    <Shell>
      <StaffSettings area="teacher" />
    </Shell>
  );
}
