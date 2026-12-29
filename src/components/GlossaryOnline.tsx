"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api";
import type { OnlineAnswer } from "@/lib/glossaryOnline";
import { Mascot } from "./Mascot";

type State = { kind: "idle" | "loading" | "none" } | { kind: "error"; text: string } | { kind: "found"; answer: OnlineAnswer };

/** « Chercher en ligne » : un résumé de Vikidia ou de Wikipédia, toujours à part de nos mots et avec sa source. À monter avec `key={word}`. */
export function GlossaryOnline({ word, missing }: { word: string; missing: boolean }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function search() {
    setState({ kind: "loading" });
    try {
      const r = await apiFetch(`/api/glossaire?q=${encodeURIComponent(word)}`, { signal: AbortSignal.timeout(20_000) });
      const data = (await r.json().catch(() => null)) as { answer?: OnlineAnswer | null; error?: string } | null;
      if (!r.ok || !data) setState({ kind: "error", text: data?.error ?? "La recherche n’a pas marché. Réessaie dans un instant." });
      else setState(data.answer ? { kind: "found", answer: data.answer } : { kind: "none" });
    } catch {
      setState({ kind: "error", text: "Pas de réponse d’internet. Les mots de KyaCode, eux, marchent sans connexion." });
    }
  }

  return (
    <section aria-label="Recherche en ligne" className="mb-6 rounded-[22px] border px-5 py-5" style={{ background: "var(--paper)", borderColor: "var(--line)" }}>
      <div aria-live="polite">
        {state.kind === "found" ? (
          <>
            <h2 className="font-display m-0 text-[19px] font-semibold">{state.answer.title}</h2>
            <p className="m-0 mt-1.5 text-[14.5px] leading-relaxed" style={{ color: "var(--ink-soft)" }}>{state.answer.text}</p>
            <p className="m-0 mt-3 text-[13px]" style={{ color: "var(--ink-soft)" }}>
              Source :{" "}
              <a href={state.answer.url} target="_blank" rel="noreferrer" className="font-semibold" style={{ color: "var(--accent)" }}>
                {state.answer.source}, « {state.answer.title} »
              </a>
              , texte sous licence CC BY-SA. Il vient d’internet : Kya ne l’a pas écrit.
            </p>
          </>
        ) : (
          <div className="flex items-center gap-4">
            <Mascot mood={state.kind === "none" ? "curious" : "think"} size={58} />
            <div className="min-w-0">
              <p className="m-0 text-[14.5px] [overflow-wrap:anywhere]">
                {state.kind === "none"
                  ? `Je n’ai pas trouvé « ${word} » en informatique, même en ligne. Vérifie l’orthographe, ou demande à ton prof.`
                  : state.kind === "error"
                    ? state.text
                    : missing
                      ? `« ${word} » n’est pas dans notre glossaire. Je peux regarder dans une encyclopédie en ligne.`
                      : `Ce n’est pas ce que tu cherches ? Je peux regarder « ${word} » dans une encyclopédie en ligne.`}
              </p>
              {state.kind !== "none" && (
                <button type="button" className={`${missing ? "btn-primary" : "btn-ghost"} btn-sm mt-2.5`} disabled={state.kind === "loading"} onClick={() => void search()}>
                  {state.kind === "loading" ? "Kya cherche…" : state.kind === "error" ? "Réessayer" : "Chercher en ligne"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
