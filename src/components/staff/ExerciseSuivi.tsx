"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { PARTICIPATION_RULE, participationStats } from "@/lib/participation";
import type { Help } from "@/lib/teacherDashboard";
import { Avatar } from "./kit";
import { StudentLivePanel } from "./StudentLivePanel";

// « Qui l'a fait ? » : pour un exercice donné par le ou la prof, chaque élève de chaque classe (réussi, essayé, pas
// commencé), sa note de participation, et son code à un clic, où l'on peut laisser un commentaire.

type Row = { id: string; name: string; status: "passed" | "started" | "todo"; late: boolean; help: Help; attempts: number; passedAt: number | null; note: number; comments: number };
type Data = { classes: { id: string; name: string; given: string; deadline: string | null; students: Row[] }[] };

const STATE = {
  passed: { text: "Réussi", sign: "✓", color: "var(--success)", bg: "var(--success-soft)" },
  started: { text: "Essayé", sign: "✗", color: "var(--warn)", bg: "var(--warn-soft)" },
  todo: { text: "Pas commencé", sign: "–", color: "var(--ink-soft)", bg: "var(--bg-soft)" },
};
const fmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const num = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export function ExerciseSuivi({ exerciseId }: { exerciseId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<{ classId: string; studentId: string } | null>(null);
  const load = useCallback(async () => {
    const r = await fetch(`/api/exercices-profs/${encodeURIComponent(exerciseId)}/suivi`, { cache: "no-store" }).catch(() => null);
    setFailed(!r?.ok);
    if (r?.ok) setData((await r.json()) as Data);
  }, [exerciseId]);
  useEffect(() => {
    void load(); // eslint-disable-line react-hooks/set-state-in-effect -- premier chargement
    const t = window.setInterval(() => !document.hidden && void load(), 20_000);
    return () => window.clearInterval(t);
  }, [load]);

  if (!data) return <p role="status" className="m-0 border-t pt-3 text-[13.5px]" style={{ borderColor: "var(--line)", color: "var(--ink-soft)" }}>{failed ? "Impossible de charger le suivi. Nouvel essai dans un instant…" : "Chargement du suivi…"}</p>;
  return (
    <div className="border-t pt-4" style={{ borderColor: "var(--line)" }}>
      {data.classes.map((c) => {
        const s = participationStats(c.students);
        const order = { todo: 0, started: 1, passed: 2 };
        return (
          <section key={c.id} className="mb-5 last:mb-2">
            <h4 className="m-0 text-[15px] font-semibold">{c.name}</h4>
            <p className="m-0 text-[13px]" style={{ color: "var(--ink-soft)" }}>{c.given}{c.deadline ? `, à rendre le ${fmt.format(new Date(c.deadline))}` : ", sans date limite"}</p>
            {!c.students.length ? (
              <p className="m-0 mt-2 text-[14px]">Pas encore d’élève dans cette classe.</p>
            ) : (
              <>
                <dl className="m-0 mt-3 grid grid-cols-3 gap-2 text-center">
                  {[
                    ["Ont travaillé", `${s.worked} sur ${s.total}`, `${s.participation} %`],
                    ["Ont réussi", `${s.passed} sur ${s.total}`, `${s.success} %`],
                    ["Participation", `${num.format(s.average)} / 20`, "moyenne"],
                  ].map(([label, value, small]) => (
                    <div key={label} className="flex flex-col rounded-xl px-1 py-2" style={{ background: "var(--bg-soft)" }}>
                      <dt className="text-[12.5px]" style={{ color: "var(--ink-soft)" }}>{label}</dt>
                      <dd className="m-0 text-[16px] font-semibold tabular-nums">{value}</dd>
                      <dd className="m-0 text-[12.5px]" style={{ color: "var(--ink-soft)" }}>{small}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-2 flex h-2.5 overflow-hidden rounded-full" aria-hidden style={{ background: "var(--bg-soft)" }}>
                  <span style={{ width: `${(s.passed / s.total) * 100}%`, background: "var(--success)" }} />
                  <span style={{ width: `${(s.tried / s.total) * 100}%`, background: "var(--warn)" }} />
                </div>
                <ul className="m-0 mt-3 flex list-none flex-col gap-1.5 p-0">
                  {[...c.students].sort((a, b) => order[a.status] - order[b.status]).map((r) => {
                    const look = STATE[r.status];
                    const bits = [
                      r.passedAt ? fmt.format(r.passedAt) : "",
                      r.late ? "en retard" : "",
                      r.attempts ? `${r.attempts} essai${r.attempts > 1 ? "s" : ""} raté${r.attempts > 1 ? "s" : ""}` : "",
                      r.help === "paste" || r.help === "both" ? "code collé" : "",
                      r.comments ? `${r.comments} commentaire${r.comments > 1 ? "s" : ""} de toi` : "",
                    ].filter(Boolean);
                    return (
                      <li key={r.id}>
                        <button type="button" disabled={r.status === "todo"} onClick={() => setOpen({ classId: c.id, studentId: r.id })} className="flex min-h-13 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left enabled:hover:border-[var(--accent)] disabled:cursor-default" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
                          <Avatar id={r.id} name={r.name} size={34} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14.5px] font-semibold">{r.name}</span>
                            <span className="block text-[12.5px]" style={{ color: "var(--ink-soft)" }}>{bits.join(", ") || (r.status === "todo" ? "Rien encore" : "Voir son code")}</span>
                          </span>
                          <span className="flex flex-none flex-col items-end gap-0.5">
                            <span className="rounded-full px-2 py-0.5 text-[12.5px] font-semibold" style={{ background: look.bg, color: look.color }}>{look.sign} {look.text}</span>
                            <span className="text-[12.5px] tabular-nums" style={{ color: "var(--ink-soft)" }}>{r.note} / 20</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        );
      })}
      <p className="m-0 text-[12.5px]" style={{ color: "var(--ink-soft)" }}>Note de participation : {PARTICIPATION_RULE}. Touche un·e élève pour voir son code et le commenter.</p>
      {open &&
        createPortal(
          <StudentLivePanel classId={open.classId} studentId={open.studentId} exerciseId={exerciseId} onClose={() => { setOpen(null); void load(); }} />,
          document.body,
        )}
    </div>
  );
}
