"use client";

import { useEffect, useRef, useState } from "react";
import { complete, shown as gitShown } from "@/lib/git/course";
import type { Line } from "@/lib/git/sim";

/** `prompt` remplace l'invite « projet (branche) $ » de Git (parcours Linux). */
export type Entry = { line: string; branch: string | null; prompt?: string; out: Line[] };

const COLOR: Record<NonNullable<Line["kind"]>, string> = {
  ok: "var(--editor-str)",
  add: "var(--editor-str)",
  err: "var(--editor-err)",
  del: "var(--editor-err)",
  dim: "var(--editor-ink-soft)",
  head: "var(--editor-kw)",
};

type Props = { entries: Entry[]; chips: string[]; options: string[]; onRun: (line: string) => void; /** L'invite de la prochaine ligne. */ prompt?: string; placeholder?: string; shown?: (line: string) => string | null };

export function Terminal({ entries, chips, options, onRun, prompt, placeholder = "git status", shown = gitShown }: Props) {
  const [text, setText] = useState("");
  const [back, setBack] = useState(0);
  const screen = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const typed = entries.map((e) => e.line).filter((l) => !l.startsWith(":"));

  useEffect(() => {
    if (screen.current) screen.current.scrollTop = screen.current.scrollHeight;
  }, [entries]);

  const submit = () => {
    if (!text.trim()) return;
    onRun(text.trim());
    setText("");
    setBack(0);
  };
  const recall = (n: number) => {
    const to = Math.max(0, Math.min(typed.length, n));
    setBack(to);
    setText(to ? typed[typed.length - to] : "");
  };
  /** Pose une commande dans la ligne, le curseur là où il reste quelque chose à écrire. */
  const pick = (chip: string) => {
    setText(chip);
    const at = chip.endsWith('""') ? chip.length - 1 : chip.length;
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(at, at);
    });
  };

  return (
    <div data-code-editor="" className="flex min-w-0 flex-col overflow-hidden rounded-[12px] border font-mono [font-variant-ligatures:none]" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)", borderColor: "var(--editor-line)" }}>
      <div ref={screen} role="log" aria-label="Terminal" tabIndex={0} className="h-[250px] overflow-auto px-3.5 pt-3 text-[13.5px] leading-[1.6] md:h-[300px]" onClick={() => !getSelection()?.toString() && input.current?.focus({ preventScroll: true })}>
        {!entries.length && <p className="m-0" style={{ color: "var(--editor-ink-soft)" }}>Tape une commande, puis Entrée. « help » montre toutes les commandes.</p>}
        {entries.map((e, i) => (
          <div key={i} className="mb-1.5 whitespace-pre-wrap [overflow-wrap:anywhere]">
            {shown(e.line) ? (
              <p className="m-0" style={{ color: "var(--editor-fn)" }}>{shown(e.line)}</p>
            ) : (
              <p className="m-0">
                {e.prompt ? <Host text={e.prompt} /> : <Prompt branch={e.branch} />} {e.line}
              </p>
            )}
            {/* Une ligne de tableau ne se coupe pas : sur téléphone, on la fait défiler. */}
            {e.out.map((l, j) => (
              <p key={j} className={/\S {3,}\S/.test(l.text) ? "m-0 whitespace-pre" : "m-0"} style={{ color: l.kind && COLOR[l.kind], fontWeight: l.kind === "head" ? 600 : undefined }}>{l.text || " "}</p>
            ))}
          </div>
        ))}
      </div>
      {prompt && <p className="m-0 border-t px-3.5 pt-2 text-[13px] [overflow-wrap:anywhere]" style={{ borderColor: "var(--editor-line)" }}><Host text={prompt} /></p>}
      <form
        className={`flex items-center gap-2 px-3.5 py-2 ${prompt ? "" : "border-t"}`}
        style={{ borderColor: "var(--editor-line)" }}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <span aria-hidden="true" style={{ color: "var(--editor-str)" }}>{prompt?.endsWith("#") ? "#" : "$"}</span>
        <input
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              recall(back + (e.key === "ArrowUp" ? 1 : -1));
            } else if (e.key === "Tab" && !e.shiftKey && text.trim()) {
              e.preventDefault();
              setText(complete(text, options));
            }
          }}
          aria-label="Ta commande"
          placeholder={placeholder}
          maxLength={400}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="send"
          className="min-h-[36px] min-w-0 flex-1 border-0 bg-transparent text-[16px] outline-none placeholder:opacity-40"
          style={{ color: "var(--editor-ink)" }}
        />
        <button type="submit" disabled={!text.trim()} className="min-h-[36px] rounded-[8px] px-3 font-sans text-[13.5px] font-semibold disabled:opacity-40" style={{ background: "var(--editor-kw)", color: "var(--editor-bg)" }}>
          Lancer
        </button>
      </form>
      <div className="flex flex-wrap gap-1.5 border-t px-3 py-2.5" style={{ borderColor: "var(--editor-line)" }}>
        {chips.map((c) => (
          <button key={c} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(c)} className="min-h-[34px] rounded-[7px] border px-2.5 text-[12.5px]" style={{ borderColor: "var(--editor-line)", color: "var(--editor-ink)" }}>
            {c.trim()}
          </button>
        ))}
      </div>
    </div>
  );
}

/** kya@serveur:~$ — le nom de l'ordinateur change de couleur dès qu'on n'est plus sur le sien. */
function Host({ text }: { text: string }) {
  const [who, where] = [text.slice(0, text.indexOf(":")), text.slice(text.indexOf(":"))];
  return <span style={{ color: "var(--editor-ink-soft)" }}><b style={{ color: who.endsWith("@portable") ? "var(--editor-str)" : "var(--editor-num)" }}>{who}</b>{where}</span>;
}

function Prompt({ branch }: { branch: string | null }) {
  return (
    <span style={{ color: "var(--editor-ink-soft)" }}>
      projet{branch && <span style={{ color: "var(--editor-num)" }}> ({branch})</span>} <span style={{ color: "var(--editor-str)" }}>$</span>
    </span>
  );
}
