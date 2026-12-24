"use client";

import { useEffect, useRef, useState } from "react";
import { hasMarkers } from "@/lib/git/sim";

/** Le petit éditeur de fichier des terminaux simulés (Git, Linux). */
export function FileEditor({ file, text, note, max = 2000, onSave, onClose }: { file: string; text: string; note?: string; max?: number; onSave: (text: string) => void; onClose: () => void }) {
  const [value, setValue] = useState(text);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <section data-code-editor="" className="overflow-hidden rounded-[12px] border" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)", borderColor: "var(--accent)" }}>
      <h3 className="m-0 border-b px-3.5 py-2 font-mono text-[13.5px]" style={{ borderColor: "var(--editor-line)", color: "var(--editor-ink)" }}>{file}</h3>
      {note && <p className="m-0 px-3.5 pt-2.5 text-[13.5px] leading-relaxed" style={{ color: "var(--editor-num)" }}>{note}</p>}
      {hasMarkers(value) && (
        <p className="m-0 px-3.5 pt-2.5 text-[13.5px] leading-relaxed" style={{ color: "var(--editor-num)" }}>
          Au-dessus de ======= : ta version. En dessous : celle de l’autre branche. Garde le bon texte et efface les trois lignes de marques.
        </p>
      )}
      <textarea
        ref={box}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-label={`Contenu de ${file}`}
        rows={Math.max(5, value.split("\n").length + 1)}
        maxLength={max}
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
        className="block w-full resize-none border-0 bg-transparent px-3.5 py-3 font-mono text-[16px] leading-relaxed outline-none [font-variant-ligatures:none]"
        style={{ color: "var(--editor-ink)" }}
      />
      <div className="flex flex-wrap gap-2 border-t p-2.5" style={{ borderColor: "var(--editor-line)" }}>
        <button className="rounded-[8px] px-3.5 py-2 text-[14px] font-semibold" style={{ background: "var(--editor-kw)", color: "var(--editor-bg)" }} onClick={() => onSave(value.replace(/\s+$/, ""))}>Enregistrer le fichier</button>
        <button className="px-3 py-2 text-[14px]" style={{ color: "var(--editor-ink-soft)" }} onClick={onClose}>Fermer sans enregistrer</button>
      </div>
    </section>
  );
}
