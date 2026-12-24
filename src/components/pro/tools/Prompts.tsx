"use client";

import { useMemo, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { clean } from "@/lib/pro/clean";
import { buildPrompt, EMPTY, FIELDS, MAX_FIELD, MAX_NAME, missing, MODELS, PROMPTS_KEY, readLibrary, withSaved, type Draft } from "@/lib/pro/prompts";
import { confirmAction } from "@/lib/swal";
import { AppLink } from "../../AppLink";
import { card, cardStyle, soft } from "../../parts/ui";
import { CopyBox } from "../ProExercises";
import { inputCls, inputStyle, newId, ToolHead } from "./kit";

export function Prompts() {
  const raw = useAppStore((s) => s.code[PROMPTS_KEY]);
  const saveCode = useAppStore((s) => s.saveCode);
  const library = useMemo(() => readLibrary(raw), [raw]);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [name, setName] = useState("");
  const [id, setId] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const prompt = buildPrompt(draft);
  const todo = missing(draft);
  const secrets = useMemo(() => clean(prompt).found, [prompt]);

  const open = (d: Draft, n: string, savedId: string | null) => {
    setDraft({ but: d.but, contexte: d.contexte, format: d.format, limites: d.limites, ask: d.ask });
    setName(n);
    setId(savedId);
    setNote(null);
    document.getElementById("atelier")?.scrollIntoView({ block: "start" });
  };
  /** Une consigne écrite et pas gardée ne disparaît pas sans prévenir. */
  const change = async (d: Draft, n: string, savedId: string | null) => {
    const before = library.find((s) => s.id === id) ?? MODELS.find((m) => m.name === name) ?? EMPTY;
    const lost = FIELDS.some((f) => draft[f.id].trim() && draft[f.id] !== before[f.id]);
    if (lost && !(await confirmAction({ title: "Remplacer votre consigne ?", text: "Celle que vous écrivez n’est pas gardée.", confirm: "Remplacer", icon: "question" }))) return;
    open(d, n, savedId);
  };
  const save = () => {
    const label = name.trim();
    if (!label) return setNote({ ok: false, text: "Donnez un nom à cette consigne pour la retrouver." });
    const entry = { ...draft, id: id ?? newId(), name: label };
    const next = withSaved(library, entry);
    if (!next) return setNote({ ok: false, text: "Votre bibliothèque est pleine : supprimez une consigne que vous n’utilisez plus." });
    saveCode(PROMPTS_KEY, next);
    setId(entry.id);
    setNote({ ok: true, text: `« ${label} » est dans votre bibliothèque.` });
  };
  const remove = async (sid: string, label: string) => {
    if (!(await confirmAction({ title: `Supprimer « ${label} » ?`, text: "Cette consigne sera retirée de votre bibliothèque.", confirm: "Supprimer", danger: true }))) return;
    saveCode(PROMPTS_KEY, JSON.stringify(library.filter((s) => s.id !== sid)));
    if (sid === id) setId(null);
  };

  return (
    <>
      <ToolHead title="Atelier de consignes">Remplissez quatre cases : la demande s’écrit toute seule. Gardez celles qui marchent pour les réutiliser.</ToolHead>

      <section className="mt-7">
        <h2 className="m-0 text-[22px]">Ma bibliothèque</h2>
        {library.length === 0 ? (
          <p className="m-0 mt-1 text-[16px]" style={soft}>Vide pour l’instant. Écrivez une consigne, ou partez d’un modèle.</p>
        ) : (
          <ul className="m-0 mt-3 list-none border-t p-0" style={{ borderColor: "var(--line-strong)" }}>
            {library.map((s) => (
              <li key={s.id} className="flex items-center gap-3 border-b" style={{ borderColor: "var(--line)" }}>
                <button type="button" className="min-h-12 min-w-0 flex-1 truncate py-2 text-left text-[16px] font-semibold hover:underline" aria-current={s.id === id ? "true" : undefined} style={{ color: s.id === id ? "var(--accent)" : "var(--ink)" }} onClick={() => void change(s, s.name, s.id)}>{s.name}</button>
                <button type="button" className="min-h-11 text-[14.5px] underline underline-offset-2" style={soft} aria-label={`Supprimer ${s.name}`} onClick={() => void remove(s.id, s.name)}>Supprimer</button>
              </li>
            ))}
          </ul>
        )}
        <p className="m-0 mt-5 text-[15.5px] font-semibold">Partir d’un modèle</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {MODELS.map((m) => <button key={m.name} type="button" className="btn-ghost btn-sm" onClick={() => void change(m, m.name, null)}>{m.name}</button>)}
        </div>
      </section>

      <section id="atelier" className="mt-10 scroll-mt-20">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="m-0 text-[22px]">Votre consigne</h2>
          {(prompt || name) && <button type="button" className="min-h-9 text-[14.5px] underline underline-offset-2" style={soft} onClick={() => void change(EMPTY, "", null)}>Nouvelle consigne</button>}
        </div>
        <div className="mt-3 grid grid-cols-1 gap-5">
          {FIELDS.map((f) => (
            <label key={f.id} className="block text-[16px] font-semibold">
              {f.label} <span className="font-normal" style={soft}>{f.hint}</span>
              <textarea value={draft[f.id]} maxLength={MAX_FIELD} rows={f.id === "contexte" ? 4 : 2} placeholder={`Ex. : ${f.example}`} onChange={(e) => { setDraft({ ...draft, [f.id]: e.target.value }); setNote(null); }} className={`${inputCls} mt-1.5 resize-y font-normal`} style={inputStyle} />
            </label>
          ))}
          <label className="flex min-h-11 items-start gap-3 text-[15.5px]">
            <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={draft.ask} onChange={(e) => setDraft({ ...draft, ask: e.target.checked })} />
            Demander à l’intelligence artificielle de poser ses questions avant de répondre
          </label>
        </div>
      </section>

      {prompt && (
        <section className="mt-8">
          <h2 className="m-0 mb-3 text-[22px]">Prête à copier</h2>
          {secrets.length > 0 && (
            <p role="status" className="m-0 mb-3 rounded-[12px] border p-3.5 text-[15.5px] leading-relaxed" style={{ borderColor: "var(--warn)" }}>
              <b>Attention, données privées :</b> {secrets.slice(0, 5).map((s) => s.value).join(", ")}{secrets.length > 5 ? "…" : ""}. Masquez-les avant d’envoyer, avec le <AppLink to="pro/nettoyeur" style={{ color: "var(--accent)" }}>nettoyeur de données</AppLink>.
            </p>
          )}
          <CopyBox text={prompt} />
          {todo.length > 0 && <p className="m-0 mt-3 text-[15.5px]" style={soft}>Pour une meilleure réponse, ajoutez : {todo.map((f) => f.label.toLowerCase()).join(", ")}.</p>}
          <div className={`${card} mt-5 flex flex-wrap items-end gap-3 p-4 sm:p-5`} style={cardStyle}>
            <label className="min-w-[min(240px,100%)] flex-1 text-[15px] font-semibold">
              Nom de la consigne
              <input value={name} maxLength={MAX_NAME} onChange={(e) => { setName(e.target.value); setNote(null); }} placeholder="Ex. : Réponse à un retard" className={`${inputCls} mt-1 font-normal`} style={inputStyle} />
            </label>
            <button type="button" className="btn-primary" onClick={save}>{id ? "Enregistrer les changements" : "Garder dans ma bibliothèque"}</button>
            {note && <p role="status" className="m-0 w-full text-[15px]" style={{ color: note.ok ? "var(--success)" : "var(--error)" }}>{note.text}</p>}
          </div>
        </section>
      )}
    </>
  );
}
