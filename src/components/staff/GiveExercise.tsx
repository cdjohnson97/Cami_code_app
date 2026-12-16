"use client";

import { useState } from "react";
import { alertError, toast } from "@/lib/swal";
import { Button, Field, fieldCls, fieldStyle } from "./kit";

export type GivenClass = { id: string; name: string };

/**
 * « Donner à mes élèves » : un devoir d'un seul exercice par classe cochée (`POST /api/devoirs`, la même route
 * que l'onglet Devoirs). L'élève le trouve dans « Devoirs » et « Exercices du prof », avec la pastille de nouveauté.
 */
export function GiveExercise({ exercise, classes, givenTo, onClose, onGiven }: { exercise: { id: string; title: string }; classes: GivenClass[]; givenTo: string[]; onClose: () => void; onGiven: () => void }) {
  const free = classes.filter((c) => !givenTo.includes(c.id));
  // Une seule classe possible : déjà cochée.
  const [picked, setPicked] = useState<string[]>(() => (free.length === 1 ? [free[0].id] : []));
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);

  async function give() {
    setBusy(true);
    const failed: string[] = [];
    for (const id of picked) {
      const r = await fetch("/api/devoirs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classId: id, exerciseIds: [exercise.id], title: exercise.title.slice(0, 100), dueDate: due || null }),
      }).catch(() => null);
      if (!r?.ok) failed.push(classes.find((c) => c.id === id)?.name ?? "une classe");
    }
    setBusy(false);
    if (failed.length) void alertError(`L’exercice n’a pas pu être donné à ${failed.join(", ")}. Réessaie dans un instant.`);
    else void toast("C’est donné : tes élèves le voient dans leur espace");
    if (failed.length < picked.length) onGiven();
  }

  return (
    <div className="rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg-soft)" }}>
      {!free.length ? (
        <p className="m-0 text-[13.5px]">{classes.length ? "Toutes tes classes l’ont déjà." : "Tu n’as pas encore de classe à qui le donner."}</p>
      ) : (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1 p-0 text-[13.5px] font-semibold">À quelle classe ?</legend>
          {free.map((c) => (
            <label key={c.id} className="flex cursor-pointer items-center gap-2 py-1 text-[14px]">
              <input type="checkbox" checked={picked.includes(c.id)} onChange={() => setPicked((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))} className="h-4 w-4 accent-[var(--accent)]" />
              {c.name}
            </label>
          ))}
          <Field label="Date limite (facultative)">
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={fieldCls} style={fieldStyle} />
          </Field>
        </fieldset>
      )}
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onClose}>{free.length ? "Plus tard" : "Fermer"}</Button>
        {free.length > 0 && <Button size="sm" icon="check" disabled={busy || !picked.length} onClick={() => void give()}>{busy ? "Envoi…" : "Donner"}</Button>}
      </div>
    </div>
  );
}
