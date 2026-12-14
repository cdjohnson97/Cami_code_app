"use client";

import type { FeedItem } from "@/lib/teacherDashboard";
import { HelpTag } from "./HelpTag";

// Une ligne du fil d'activité (tableau de bord et page « Activité en direct »).

export function ago(ms: number) {
  const m = Math.round(ms / 60_000);
  if (m < 1) return "à l’instant";
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  return `il y a ${d} j`;
}

export function ActivityRow({ f, now, onOpen }: { f: FeedItem; now: number; onOpen?: (f: FeedItem) => void }) {
  const body = (
    <>
      <span aria-hidden className="mt-0.5 flex-none">{f.kind === "pass" ? (f.help ? "🟠" : "✅") : "👀"}</span>
      <span className="min-w-0 flex-1">
        <span className="block break-words">
          <b>{f.studentName}</b> {f.kind === "pass" ? <>a réussi « {f.text} »</> : <>a lu ton mot : « {f.text} »</>}{" "}
          {f.kind === "pass" && <HelpTag help={f.help} />}
        </span>
        <span className="block text-[12px]" style={{ color: "var(--ink-faint)" }}>
          {f.className} · {ago(now - f.at)}
        </span>
      </span>
    </>
  );
  return onOpen && f.kind === "pass" ? (
    <button type="button" onClick={() => onOpen(f)} className="flex w-full items-start gap-3 rounded-lg px-2 py-1.5 text-left text-[14px] hover:bg-[color-mix(in_srgb,var(--accent)_7%,transparent)]" style={{ color: "var(--ink)" }}>
      {body}
    </button>
  ) : (
    <div className="flex items-start gap-3 px-2 py-1.5 text-[14px]">{body}</div>
  );
}
