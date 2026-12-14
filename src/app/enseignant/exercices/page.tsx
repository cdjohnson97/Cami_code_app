"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Button, Card, EmptyState, Loading, Message, PageHeader, Shell, ease } from "@/components/staff/kit";
import { CustomExerciseEditor, type SavedCustom } from "@/components/staff/CustomExerciseEditor";
import { alertError, confirmAction, toast } from "@/lib/swal";

// « Mes exercices » (2026-12-14) : les exercices écrits par l'enseignant·e (énoncé, code de départ, tests),
// corrigés par le moteur du cours. On les ajoute ensuite à un devoir comme ceux du parcours.

export default function ExercicesProfPage() {
  const [list, setList] = useState<SavedCustom[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<SavedCustom | "new" | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/exercices-profs", { cache: "no-store" });
    const d = (await r.json().catch(() => ({}))) as { exercises?: SavedCustom[]; error?: string };
    if (!r.ok) return setError(d.error ?? "Impossible de charger tes exercices.");
    setList(d.exercises ?? []);
  }, []);
  useEffect(() => {
    void load(); // eslint-disable-line react-hooks/set-state-in-effect -- chargement initial
  }, [load]);

  async function remove(ex: SavedCustom) {
    if (!(await confirmAction({ title: `Supprimer « ${ex.title} » ?`, text: "Le travail des élèves sur cet exercice sera effacé.", confirm: "Supprimer", danger: true }))) return;
    const r = await fetch(`/api/exercices-profs/${encodeURIComponent(ex.id)}`, { method: "DELETE" });
    const d = (await r.json().catch(() => ({}))) as { error?: string };
    if (!r.ok) return void alertError(d.error ?? "Suppression impossible.");
    void toast("Exercice supprimé");
    void load();
  }

  return (
    <Shell>
      <PageHeader
        eyebrow="Espace enseignant"
        title="Mes exercices"
        subtitle="Écris tes propres exercices : l’élève code, KyaCode le corrige avec tes tests. Ajoute-les ensuite à un devoir."
        mood="coding"
        actions={!editing && <Button icon="plus" onClick={() => setEditing("new")}>Nouvel exercice</Button>}
      />
      {error ? (
        <Message text={error} />
      ) : (
        <AnimatePresence mode="wait">
          {editing ? (
            <motion.div key="edit" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease }}>
              <CustomExerciseEditor
                initial={editing === "new" ? null : editing}
                onCancel={() => setEditing(null)}
                onSaved={() => {
                  setEditing(null);
                  void load();
                }}
              />
            </motion.div>
          ) : !list ? (
            <Loading key="loading" />
          ) : !list.length ? (
            <EmptyState key="empty" title="Aucun exercice pour l’instant" text="Crée ton premier exercice : un énoncé, un code de départ et quelques tests." action={<Button icon="plus" onClick={() => setEditing("new")}>Nouvel exercice</Button>} />
          ) : (
            <motion.div key="list" className="grid grid-cols-1 gap-3 md:grid-cols-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              {list.map((ex) => (
                <Card key={ex.id} className="flex flex-col gap-2 p-4">
                  <div className="flex items-start gap-2">
                    <h3 className="m-0 min-w-0 flex-1 truncate text-[16px] font-semibold">{ex.title}</h3>
                    <span className="shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                      {ex.lang === "python" ? "Python" : "Pseudocode"}
                    </span>
                  </div>
                  <p className="m-0 line-clamp-2 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>{ex.instr}</p>
                  <p className="m-0 text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
                    {ex.tests.length} test{ex.tests.length > 1 ? "s" : ""}
                    {ex.tests.some((t) => t.hidden) ? ` dont ${ex.tests.filter((t) => t.hidden).length} caché${ex.tests.filter((t) => t.hidden).length > 1 ? "s" : ""}` : ""}
                  </p>
                  <div className="mt-1 flex gap-2">
                    <Button size="sm" variant="soft" icon="edit" onClick={() => setEditing(ex)}>Modifier</Button>
                    <Button size="sm" variant="ghost" icon="trash" onClick={() => void remove(ex)}>Supprimer</Button>
                  </div>
                </Card>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </Shell>
  );
}
