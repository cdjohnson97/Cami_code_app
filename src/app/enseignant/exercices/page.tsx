"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Button, Card, EmptyState, Loading, Message, PageHeader, Shell, ease } from "@/components/staff/kit";
import { GiveExercise, type GivenClass } from "@/components/staff/GiveExercise";
import { ExerciseSuivi } from "@/components/staff/ExerciseSuivi";
import { CustomExerciseEditor, type SavedCustom } from "@/components/staff/CustomExerciseEditor";
import { alertError, confirmAction, toast } from "@/lib/swal";

// « Mes exercices » (2026-12-14) : les exercices écrits par l'enseignant·e (énoncé, code de départ, tests),
// corrigés par le moteur du cours. Un exercice n'arrive chez les élèves qu'une fois donné à une classe (« Donner à
// mes élèves » crée un devoir) ; on peut aussi l'ajouter à un devoir de plusieurs exercices depuis la classe.
type Mine = SavedCustom & { givenTo?: string[] };

export default function ExercicesProfPage() {
  const [list, setList] = useState<Mine[] | null>(null);
  const [classes, setClasses] = useState<GivenClass[]>([]);
  const [giving, setGiving] = useState<string | null>(null); // l'exercice dont le formulaire « Donner » est ouvert
  // L'exercice dont on regarde « qui l'a fait » ; `?suivi=<id>` vient d'une notification.
  const [watching, setWatching] = useState<string | null>(() => {
    const id = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("suivi");
    return id && `custom:${id}`;
  });
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<SavedCustom | "new" | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/exercices-profs", { cache: "no-store" });
    const d = (await r.json().catch(() => ({}))) as { exercises?: Mine[]; classes?: GivenClass[]; error?: string };
    if (!r.ok) return setError(d.error ?? "Impossible de charger tes exercices.");
    setClasses(d.classes ?? []);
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
        subtitle="Écris tes propres exercices : l’élève code, KyaCode le corrige avec tes tests. Donne-les ensuite à ta classe : c’est là que tes élèves les voient."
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
                onSaved={(id) => {
                  if (editing === "new") setGiving(id); // à peine créé, on propose de le donner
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
                <Card key={ex.id} className={`flex flex-col gap-2 p-4 ${watching === ex.id ? "md:col-span-2" : ""}`}>
                  <div className="flex items-start gap-2">
                    <h3 className="m-0 min-w-0 flex-1 truncate text-[16px] font-semibold">
                      {ex.givenTo?.length ? (
                        <button type="button" aria-expanded={watching === ex.id} className="max-w-full truncate text-left font-semibold" onClick={() => setWatching(watching === ex.id ? null : ex.id)}>{ex.title}</button>
                      ) : ex.title}
                    </h3>
                    <span className="shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                      {ex.lang === "python" ? "Python" : "Pseudocode"}
                    </span>
                  </div>
                  <p className="m-0 line-clamp-2 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>{ex.instr}</p>
                  <p className="m-0 text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
                    {ex.tests.length} test{ex.tests.length > 1 ? "s" : ""}
                    {ex.tests.some((t) => t.hidden) ? ` dont ${ex.tests.filter((t) => t.hidden).length} caché${ex.tests.filter((t) => t.hidden).length > 1 ? "s" : ""}` : ""}
                  </p>
                  <p className="m-0 text-[12.5px] font-semibold" style={{ color: ex.givenTo?.length ? "var(--success)" : "var(--warn)" }}>
                    {ex.givenTo?.length ? `✓ Donné à ${ex.givenTo.map((c) => classes.find((x) => x.id === c)?.name ?? "une classe").join(", ")}` : "Pas encore donné : tes élèves ne le voient pas"}
                  </p>
                  {giving === ex.id && (
                    <GiveExercise
                      exercise={ex}
                      classes={classes}
                      givenTo={ex.givenTo ?? []}
                      onClose={() => setGiving(null)}
                      onGiven={() => {
                        setGiving(null);
                        void load();
                      }}
                    />
                  )}
                  <div className="mt-1 flex flex-wrap gap-2">
                    {!!ex.givenTo?.length && <Button size="sm" variant={watching === ex.id ? "primary" : "soft"} icon="chart" onClick={() => setWatching(watching === ex.id ? null : ex.id)}>{watching === ex.id ? "Fermer le suivi" : "Qui l’a fait ?"}</Button>}
                    {giving !== ex.id && <Button size="sm" icon="calendar" onClick={() => setGiving(ex.id)}>Donner à mes élèves</Button>}
                    <Button size="sm" variant="soft" icon="edit" onClick={() => setEditing(ex)}>Modifier</Button>
                    <Button size="sm" variant="ghost" icon="trash" onClick={() => void remove(ex)}>Supprimer</Button>
                  </div>
                  {watching === ex.id && <ExerciseSuivi exerciseId={ex.id} />}
                </Card>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </Shell>
  );
}
