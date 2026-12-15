"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Card, ease } from "./kit";
import { Icon } from "./icons";
import { alertError, confirmAction, toast } from "@/lib/swal";

// Les badges de la classe et à qui ils sont décernés (2026-12-15) : le ou la prof coche les élèves qui
// le méritent ; l'élève le voit « reçu » dans son espace (et dans la fenêtre de nouveautés de l'accueil).

export type AwardBadge = { id: string; name: string; description: string; icon: string; awardedTo?: string[] };

export function BadgeAwards({ classId, badges, students, onChange }: { classId: string; badges: AwardBadge[]; students: { id: string; name: string | null }[]; onChange: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // Coche affichée tout de suite, en attendant que la classe soit relue.
  const [pending, setPending] = useState<Record<string, boolean>>({});

  async function toggle(b: AwardBadge, studentId: string, award: boolean) {
    const key = `${b.id}:${studentId}`;
    setBusy(key);
    setPending((p) => ({ ...p, [key]: award }));
    const r = await fetch(`/api/classes/${classId}/badges`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ badgeId: b.id, studentId, award }) });
    setBusy(null);
    if (!r.ok) setPending((p) => {
      const { [key]: _gone, ...rest } = p; // eslint-disable-line @typescript-eslint/no-unused-vars
      return rest;
    });
    if (!r.ok) return void alertError(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Impossible de modifier le badge.");
    if (award) void toast(`${b.icon} Badge décerné`);
    onChange();
  }

  async function remove(b: AwardBadge) {
    if (!(await confirmAction({ title: `Supprimer le badge « ${b.name} » ?`, text: "Les élèves qui l’ont reçu ne le verront plus.", confirm: "Supprimer", danger: true }))) return;
    const r = await fetch(`/api/classes/${classId}/badges?badge=${b.id}`, { method: "DELETE" });
    if (!r.ok) return void alertError("Suppression impossible.");
    onChange();
  }

  return (
    <div className="grid content-start gap-3">
      {badges.map((b, i) => {
        const given = new Set(b.awardedTo ?? []);
        const isOpen = open === b.id;
        return (
          <motion.div key={b.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: i * 0.04, ease }}>
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 flex-none items-center justify-center rounded-full text-[26px]" style={{ background: "var(--warn-soft)" }}>{b.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{b.name}</span>
                  <span className="block text-[12.5px]" style={{ color: "var(--ink-soft)" }}>{b.description}</span>
                  <span className="block text-[12px] font-semibold" style={{ color: given.size ? "var(--success)" : "var(--ink-faint)" }}>
                    {given.size ? `Décerné à ${given.size} élève${given.size > 1 ? "s" : ""}` : "Pas encore décerné"}
                  </span>
                </span>
                <button type="button" onClick={() => setOpen(isOpen ? null : b.id)} aria-expanded={isOpen} className="flex-none rounded-full px-3 py-1.5 text-[13px] font-semibold" style={{ background: "var(--accent)", color: "var(--accent-ink)" }}>
                  {isOpen ? "Fermer" : "Décerner"}
                </button>
                <button type="button" aria-label={`Supprimer le badge ${b.name}`} onClick={() => void remove(b)} className="flex-none rounded-md p-1" style={{ color: "var(--error)" }}>
                  <Icon name="trash" size={15} />
                </button>
              </div>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2, ease }} className="overflow-hidden">
                    {students.length === 0 ? (
                      <p className="m-0 mt-3 text-[13px]" style={{ color: "var(--ink-faint)" }}>Pas encore d’élève dans la classe.</p>
                    ) : (
                      <ul className="m-0 mt-3 grid max-h-64 list-none grid-cols-1 gap-1 overflow-y-auto p-0 sm:grid-cols-2">
                        {students.map((s) => (
                          <li key={s.id}>
                            <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[14px] hover:bg-[var(--bg-soft)]">
                              <input type="checkbox" checked={pending[`${b.id}:${s.id}`] ?? given.has(s.id)} disabled={busy === `${b.id}:${s.id}`} onChange={(e) => void toggle(b, s.id, e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
                              {s.name || "Élève"}
                            </label>
                          </li>
                        ))}
                      </ul>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </Card>
          </motion.div>
        );
      })}
    </div>
  );
}
