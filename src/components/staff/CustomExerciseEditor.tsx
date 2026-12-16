"use client";

import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CodeEditor } from "@/components/CodeEditor";
import { CUSTOM_EXAMPLES, CUSTOM_LIMITS, expectedFor, gradeCustom, runCustom, testWarnings, type CustomExercise, type CustomTest, type TestResult } from "@/lib/customExercise";
import { alertError, confirmAction, toast } from "@/lib/swal";
import { Button, Card, Field, ease, fieldCls, fieldStyle } from "./kit";
import { Icon } from "./icons";

// L'éditeur d'un exercice de prof : énoncé, langage, code de départ, solution, tests. « Tester ma
// solution » corrige dans le navigateur ; le serveur refait la même vérification à l'enregistrement.

export type SavedCustom = CustomExercise & { id: string; updatedAt?: string };

const EMPTY: CustomExercise = {
  title: "",
  instr: "",
  lang: "python",
  starter: "",
  solution: "",
  tests: [{ call: "", expected: "", hidden: false }],
};

const EXAMPLES = {
  python: { call: "print(carre(3))", expected: "9" },
  pseudo: { call: "", expected: "Bonjour\n15" },
};

export function CustomExerciseEditor({ initial, onSaved, onCancel }: { initial?: SavedCustom | null; onSaved: (id: string) => void; onCancel: () => void }) {
  const [ex, setEx] = useState<CustomExercise>(() => (initial ? { ...initial, tests: initial.tests.map((t) => ({ ...t })) } : EMPTY));
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof CustomExercise>(k: K, v: CustomExercise[K]) => {
    setEx((e) => ({ ...e, [k]: v }));
    setResults(null);
  };
  const setTest = (i: number, t: Partial<CustomTest>) => set("tests", ex.tests.map((x, j) => (j === i ? { ...x, ...t } : x)));

  function tryIt() {
    if (!ex.solution.trim()) return void alertError("Écris d’abord ta solution.");
    // Tous les tests visibles pour le prof : il doit voir pourquoi un test caché échoue.
    const r = gradeCustom({ lang: ex.lang, tests: ex.tests.map((t) => ({ ...t, hidden: false })) }, ex.solution);
    setResults(r.results);
    if (r.passed) void toast("Ta solution passe tous les tests");
  }

  async function save() {
    setBusy(true);
    const r = await fetch(initial ? `/api/exercices-profs/${encodeURIComponent(initial.id)}` : "/api/exercices-profs", {
      method: initial ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ex),
    });
    const d = (await r.json().catch(() => ({}))) as { error?: string; id?: string };
    setBusy(false);
    if (!r.ok) return void alertError(d.error ?? "Impossible d’enregistrer l’exercice.");
    void toast(initial ? "Exercice modifié" : "Exercice créé : donne-le maintenant à tes élèves");
    onSaved(d.id ?? initial!.id);
  }

  const example = EXAMPLES[ex.lang];
  // Aperçu de ce qu'affiche la solution seule (différé : la frappe reste fluide).
  const solution = useDeferredValue(ex.solution);
  const preview = useMemo(() => (solution.trim() ? runCustom(ex.lang, solution) : null), [ex.lang, solution]);
  const [showHelp, setShowHelp] = useState(!initial);
  async function applyExample(i: number) {
    const touched = ex.title || ex.instr || ex.solution.trim();
    if (touched && !(await confirmAction({ title: "Remplacer ce que tu as écrit ?", text: "L’exemple remplit tout le formulaire. Tu pourras ensuite le modifier.", confirm: "Utiliser l’exemple", icon: "question" }))) return;
    const e = CUSTOM_EXAMPLES[i].exercise;
    setEx({ ...e, tests: e.tests.map((t) => ({ ...t })) });
    setResults(null);
  }
  function fill(i: number) {
    if (!ex.solution.trim()) return void alertError("Écris d’abord ta solution : KyaCode affichera ce qu’elle affiche.");
    const r = expectedFor(ex.lang, ex.solution, ex.tests[i].call);
    if (r.error) return void alertError(`Ta solution s’arrête sur une erreur : ${r.error}`);
    setTest(i, { expected: r.output });
  }
  return (
    <Card className="p-4 md:p-6">
      <div className="flex flex-col gap-4">
        <HowItWorks open={showHelp} onToggle={() => setShowHelp((v) => !v)} onExample={(i) => void applyExample(i)} />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto]">
          <Field label="Titre">
            <input value={ex.title} onChange={(e) => set("title", e.target.value)} maxLength={CUSTOM_LIMITS.title} placeholder="Ex. : La moyenne de la classe" className={fieldCls} style={fieldStyle} />
          </Field>
          <Field label="Langage">
            <div className="flex gap-2" role="radiogroup" aria-label="Langage">
              {(["python", "pseudo"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={ex.lang === l}
                  onClick={() => set("lang", l)}
                  className="rounded-[12px] border px-3.5 py-2.5 text-[14px] font-semibold"
                  style={ex.lang === l ? { background: "var(--accent)", color: "var(--accent-ink)", borderColor: "transparent" } : { borderColor: "var(--line-strong)", color: "var(--ink-soft)" }}
                >
                  {l === "python" ? "Python" : "Pseudocode"}
                </button>
              ))}
            </div>
          </Field>
        </div>

        <Field label="Énoncé" hint="Texte simple. Mets du code entre accents graves : `total = a + b`. Une ligne vide sépare les paragraphes.">
          <textarea value={ex.instr} onChange={(e) => set("instr", e.target.value)} maxLength={CUSTOM_LIMITS.instr} rows={5} placeholder="Explique ce que l’élève doit écrire, avec un exemple." className={fieldCls} style={fieldStyle} />
        </Field>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Pas de <Field> (un <label>) autour d'un éditeur : un clic dedans activerait le 1er bouton de sa barre de symboles. */}
          <CodeField label="Code de départ (ce que l’élève voit en arrivant, peut rester vide)">
            <CodeEditor key={`starter-${ex.lang}`} value={ex.starter} onChange={(v) => set("starter", v)} lang={ex.lang} />
          </CodeField>
          <CodeField label="Ta solution (jamais montrée à l’élève)">
            <CodeEditor key={`solution-${ex.lang}`} value={ex.solution} onChange={(v) => set("solution", v)} lang={ex.lang} />
            {preview && (
              <div className="mt-2 rounded-xl border p-2.5 text-[12.5px]" style={{ borderColor: preview.error ? "var(--error)" : "var(--line)", background: "var(--bg-soft)" }}>
                <span className="font-semibold" style={{ color: "var(--ink-soft)" }}>Ta solution affiche :</span>
                <pre className="m-0 mt-1 max-h-32 overflow-auto whitespace-pre-wrap font-mono text-[12.5px]">
                  {preview.output || (preview.error ? "" : "(rien : si c’est une fonction, appelle-la dans le « code ajouté » d’un test)")}
                  {preview.error && <span style={{ color: "var(--error)" }}>{preview.error}</span>}
                </pre>
              </div>
            )}
          </CodeField>
        </div>

        <div>
          <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="m-0 text-[14px] font-semibold">Tests ({ex.tests.length} / {CUSTOM_LIMITS.tests})</p>
              <p className="m-0 text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
                Le code de l’élève est exécuté, suivi du « code ajouté » s’il y en a (par ex. <code>{example.call || "rien : on compare tout ce que le programme affiche"}</code>). Sa sortie doit être exactement la sortie attendue. Un test caché ne montre rien à l’élève, sauf réussi ou raté.
              </p>
            </div>
            <Button size="sm" variant="soft" icon="plus" disabled={ex.tests.length >= CUSTOM_LIMITS.tests} onClick={() => set("tests", [...ex.tests, { call: "", expected: "", hidden: false }])}>
              Ajouter un test
            </Button>
          </div>
          <div className="flex flex-col gap-2">
            {ex.tests.map((t, i) => {
              const r = results?.[i];
              return (
                <div key={i} className="rounded-xl border p-3" style={{ borderColor: r ? (r.ok ? "#23A55A" : "var(--error)") : "var(--line)" }}>
                  <div className="mb-2 flex items-center gap-2">
                    <b className="text-[13.5px]">Test {i + 1}</b>
                    {r && <span className="text-[12.5px] font-semibold" style={{ color: r.ok ? "#1E9150" : "var(--error)" }}>{r.ok ? "✓ ta solution passe" : "✗ ta solution ne passe pas"}</span>}
                    <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-[13px]">
                      <input type="checkbox" checked={t.hidden} onChange={(e) => setTest(i, { hidden: e.target.checked })} className="h-4 w-4 accent-[var(--accent)]" />
                      Caché
                    </label>
                    <button type="button" aria-label={`Supprimer le test ${i + 1}`} disabled={ex.tests.length <= 1} onClick={() => set("tests", ex.tests.filter((_, j) => j !== i))} className="rounded-md p-1 disabled:opacity-30" style={{ color: "var(--error)" }}>
                      <Icon name="trash" size={15} />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    <Field label="Code ajouté après celui de l’élève (facultatif)">
                      <textarea value={t.call} onChange={(e) => setTest(i, { call: e.target.value })} rows={2} maxLength={CUSTOM_LIMITS.call} placeholder={example.call || "(vide)"} className={`${fieldCls} font-mono text-[13px]`} style={fieldStyle} />
                    </Field>
                    <Field label="Sortie attendue">
                      <textarea value={t.expected} onChange={(e) => setTest(i, { expected: e.target.value })} rows={2} maxLength={CUSTOM_LIMITS.expected} placeholder={example.expected} className={`${fieldCls} font-mono text-[13px]`} style={fieldStyle} />
                    </Field>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="soft" icon="sparkle" onClick={() => fill(i)}>Remplir avec ce qu’affiche ma solution</Button>
                  </div>
                  {testWarnings(ex.lang, ex.solution, t).map((w) => (
                    <p key={w.kind} className="m-0 mt-2 rounded-lg px-2.5 py-1.5 text-[12.5px]" style={{ background: "var(--warn-soft)", color: "var(--warn)" }}>
                      ⚠️ {w.text}
                    </p>
                  ))}
                  <AnimatePresence>
                    {r && !r.ok && (
                      <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.2, ease }} className="m-0 mt-2 overflow-hidden whitespace-pre-wrap text-[12.5px]" style={{ color: "var(--error)" }}>
                        {r.error ? `Erreur : ${r.error}` : `Ta solution affiche « ${r.got} » au lieu de « ${r.expected} ».`}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>Annuler</Button>
          <Button variant="soft" icon="check" onClick={tryIt}>Tester ma solution</Button>
          <Button icon="plus" disabled={busy} onClick={() => void save()}>{busy ? "Enregistrement…" : initial ? "Enregistrer les modifications" : "Créer l’exercice"}</Button>
        </div>
      </div>
    </Card>
  );
}

function CodeField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <span className="mb-1.5 block text-[12.5px] font-semibold" style={{ color: "var(--ink-soft)" }}>
        {label}
      </span>
      {children}
    </div>
  );
}

/** « Comment ça marche ? » : le principe d'un test en 3 étapes et des exemples complets à reprendre. */
function HowItWorks({ open, onToggle, onExample }: { open: boolean; onToggle: () => void; onExample: (i: number) => void }) {
  return (
    <div className="rounded-2xl border" style={{ borderColor: "var(--accent-soft)", background: "color-mix(in srgb, var(--accent) 5%, transparent)" }}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-2 px-4 py-3 text-left text-[14.5px] font-semibold">
        <span aria-hidden>💡</span> Comment ça marche ? Et des exemples à reprendre
        <span className="ml-auto transition-transform" style={{ transform: open ? "rotate(90deg)" : undefined }} aria-hidden>▸</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease }} className="overflow-hidden">
            <div className="px-4 pb-4">
              <ol className="m-0 grid grid-cols-1 gap-2 p-0 md:grid-cols-3" style={{ listStyle: "none" }}>
                {[
                  ["1. On exécute le code", "celui de l’élève (ou ta solution quand tu cliques « Tester ma solution »)."],
                  ["2. On ajoute le « code ajouté »", "s’il y en a : en général un appel, comme print(carre(3)). Ne recopie pas ta solution."],
                  ["3. On compare ce qui s’affiche", "avec la « sortie attendue », caractère par caractère (sans guillemets)."],
                ].map(([t, d]) => (
                  <li key={t} className="rounded-xl p-3 text-[13px]" style={{ background: "var(--paper)" }}>
                    <b className="block text-[13.5px]">{t}</b>
                    <span style={{ color: "var(--ink-soft)" }}>{d}</span>
                  </li>
                ))}
              </ol>
              <p className="m-0 mt-3 text-[13px]" style={{ color: "var(--ink-soft)" }}>
                Astuce : écris ta solution, puis clique « Remplir avec ce qu’affiche ma solution » sur chaque test.
              </p>
              <p className="m-0 mt-3 mb-1.5 text-[13px] font-semibold">Partir d’un exemple :</p>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {CUSTOM_EXAMPLES.map((e, i) => (
                  <button key={e.name} type="button" onClick={() => onExample(i)} className="rounded-xl border p-3 text-left text-[13px] transition-colors hover:border-[var(--accent)]" style={{ borderColor: "var(--line)", background: "var(--paper)" }}>
                    <b className="block text-[13.5px]">{e.name} <span className="font-normal" style={{ color: "var(--ink-faint)" }}>· {e.exercise.lang === "python" ? "Python" : "Pseudocode"}</span></b>
                    <span style={{ color: "var(--ink-soft)" }}>{e.why}</span>
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

