import type { Help } from "@/lib/teacherDashboard";

// Étiquette « solution vue » / « code collé » : une réussite aidée ne vaut pas une réussite seule.
const LOOK = {
  solution: { label: "solution vue", icon: "💡", title: "L’élève a affiché la solution de cet exercice." },
  paste: { label: "code collé", icon: "📋", title: "L’élève a collé du code dans cet exercice." },
  both: { label: "solution vue + code collé", icon: "⚠️", title: "L’élève a affiché la solution et collé du code dans cet exercice." },
} as const;

export function HelpTag({ help, compact = false }: { help: Help | undefined; compact?: boolean }) {
  if (!help) return null;
  const l = LOOK[help];
  return (
    <span
      title={l.title}
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold align-middle"
      style={{ background: "color-mix(in srgb, #E8902A 15%, transparent)", color: "#B5640E" }}
    >
      <span aria-hidden>{l.icon}</span>
      {compact ? <span className="sr-only">{l.label}</span> : l.label}
    </span>
  );
}

export const HELP_LABEL = { solution: "solution vue", paste: "code collé", both: "solution vue + code collé" } as const;
