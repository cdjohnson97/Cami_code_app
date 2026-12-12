"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { highlightCode } from "@/lib/highlight";
import {
  applyCompletion,
  getCompletions,
  isIdentChar,
  type Completion,
  type CompletionKind,
  type CompletionResult,
} from "@/lib/completions";
import { diagnose, type Diagnostic } from "@/lib/diagnostics";
import { autoPair, caretPosition, indentSelection, smartBackspace, smartEnter, toggleComment, type Edit } from "@/lib/editorKeys";

// Must match the textarea/pre padding classes below (px-4 / py-3.5).
const PAD_X = 16;
const PAD_Y = 14;
const POPUP_WIDTH = 300;
const POPUP_MAX_HEIGHT = 236;
// Pause after the last keystroke before re-checking the code for errors.
const DIAGNOSE_DELAY_MS = 450;

type Popup = CompletionResult & {
  selected: number;
  manual: boolean;
  left: number;
  /** Viewport y of the caret line's top / bottom edge — the list opens below, or above if no room. */
  lineTop: number;
  lineBottom: number;
};

const KIND_BADGE: Record<CompletionKind, { glyph: string; color: string; name: string }> = {
  variable: { glyph: "x", color: "var(--editor-num)", name: "variable" },
  function: { glyph: "ƒ", color: "var(--editor-fn)", name: "fonction" },
  snippet: { glyph: "{}", color: "var(--editor-str)", name: "bloc" },
  keyword: { glyph: "k", color: "var(--editor-kw)", name: "mot-clé" },
  method: { glyph: "m", color: "var(--editor-fn)", name: "méthode" },
};

// Symbol bar: the characters beginners hunt for on a phone keyboard (or an AZERTY one). Openers
// insert their closing pair with the caret inside, or wrap the selection.
type SymbolKey = { insert: string; label?: string; name: string };
const PAIRS: Record<string, string> = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'" };
const INDENT_KEY: SymbolKey = { insert: "    ", label: "⇥", name: "Indenter (4 espaces)" };
const SYMBOLS: Record<string, SymbolKey[]> = {
  python: [
    INDENT_KEY,
    { insert: "(", name: "parenthèses" }, { insert: ":", name: "deux-points" }, { insert: '"', name: "guillemets" },
    { insert: "=", name: "égal" }, { insert: "==", name: "égal à" }, { insert: "!=", name: "différent de" },
    { insert: "<", name: "inférieur" }, { insert: ">", name: "supérieur" },
    { insert: "[", name: "crochets" }, { insert: "{", name: "accolades" },
    { insert: "+", name: "plus" }, { insert: "-", name: "moins" }, { insert: "*", name: "multiplié" }, { insert: "/", name: "divisé" },
    { insert: "%", name: "modulo" }, { insert: ",", name: "virgule" }, { insert: ".", name: "point" },
    { insert: "'", name: "apostrophes" }, { insert: "_", name: "tiret bas" }, { insert: "#", name: "commentaire" },
  ],
  pseudo: [
    INDENT_KEY,
    { insert: "(", name: "parenthèses" }, { insert: '"', name: "guillemets" },
    { insert: "=", name: "égal" }, { insert: "==", name: "égal à" }, { insert: "!=", name: "différent de" },
    { insert: "<", name: "inférieur" }, { insert: ">", name: "supérieur" }, { insert: "<=", name: "inférieur ou égal" }, { insert: ">=", name: "supérieur ou égal" },
    { insert: "+", name: "plus" }, { insert: "-", name: "moins" }, { insert: "*", name: "multiplié" }, { insert: "/", name: "divisé" },
    { insert: "%", name: "modulo" }, { insert: ",", name: "virgule" }, { insert: "[", name: "crochets" },
    { insert: "_", name: "tiret bas" }, { insert: "#", name: "commentaire" },
  ],
};

let measureCanvas: HTMLCanvasElement | null = null;

/** Viewport coordinates of character offset `pos` in the textarea (monospace, no wrapping). */
function caretCoords(ta: HTMLTextAreaElement, pos: number) {
  const style = getComputedStyle(ta);
  const lineHeight = parseFloat(style.lineHeight);
  measureCanvas ??= document.createElement("canvas");
  const ctx = measureCanvas.getContext("2d")!;
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const charWidth = ctx.measureText("M").width;

  const before = ta.value.slice(0, pos);
  const lineIndex = before.split("\n").length - 1;
  const col = pos - (before.lastIndexOf("\n") + 1);
  const rect = ta.getBoundingClientRect();
  const lineTop = rect.top + PAD_Y + lineIndex * lineHeight;
  return {
    left: rect.left + PAD_X + col * charWidth - ta.scrollLeft,
    lineTop,
    lineBottom: lineTop + lineHeight,
  };
}

export function CodeEditor({
  value,
  onChange,
  lang,
  onPasteCode,
  prelude,
  tall = false,
}: {
  value: string;
  onChange: (v: string) => void;
  lang: string;
  /** A block of code was pasted; return false to refuse the paste. */
  onPasteCode?: (pastedText: string) => boolean | void;
  /** Hidden code the program runs after (live errors take it into account). */
  prelude?: string;
  /** A bigger editor (the workshop): more room, a larger font. */
  tall?: boolean;
}) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const lineCount = value.split("\n").length;

  const [popup, setPopup] = useState<Popup | null>(null);
  // Caret, for the current-line highlight and the "Ligne · Col" readout.
  const [caret, setCaret] = useState(0);
  const caretPos = caretPosition(value, Math.min(caret, value.length));
  // Errors only show up once the learner has typed something — a pristine starter that doesn't
  // run yet (blanks to fill in) shouldn't greet them in red.
  const [touched, setTouched] = useState(false);
  const [diagnostic, setDiagnostic] = useState<Diagnostic | null>(null);

  // Lines don't wrap (see the `wrap="off"` textarea below), so a line long enough to overflow
  // horizontally makes the textarea scroll sideways on its own — natively, a textarea always
  // owns its own horizontal scroll regardless of CSS. The highlighted <pre> underneath needs its
  // scrollLeft mirrored to match, and re-synced after every re-render (re-highlighting resets
  // the <pre>'s own scrollLeft to 0, same as it would for scrollTop). Vertical scroll doesn't
  // need this: the textarea's `rows` is kept equal to the line count so it's always exactly as
  // tall as its content and never scrolls vertically on its own in the first place.
  // …except that `rows` doesn't count the horizontal scrollbar: once a line overflows, the
  // scrollbar ate the last line's room and the textarea scrolled vertically after all — the caret
  // then blinked a line off the highlighted text. So its height is set to content + scrollbar, and
  // scrollTop is mirrored too, just in case.
  function syncScrollX() {
    const ta = taRef.current;
    const pre = preRef.current;
    if (!ta || !pre) return;
    pre.scrollLeft = ta.scrollLeft;
    pre.scrollTop = ta.scrollTop;
  }
  useLayoutEffect(() => {
    const ta = taRef.current;
    if (ta) {
      ta.style.height = "auto";
      const bar = ta.offsetHeight - ta.clientHeight; // horizontal scrollbar (0 if none)
      ta.style.height = `${ta.scrollHeight + bar}px`;
      ta.scrollTop = 0;
    }
    syncScrollX();
  });

  // ---- Live errors ----
  useEffect(() => {
    if (!touched) return;
    const timer = setTimeout(() => setDiagnostic(diagnose(value, lang, prelude)), DIAGNOSE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [value, lang, touched, prelude]);

  const errorLine = diagnostic?.line ?? null;

  const highlighted = useMemo(() => {
    const lines = highlightCode(value, lang).split("\n");
    const i = errorLine ? errorLine - 1 : -1;
    if (i >= 0 && i < lines.length) {
      // Squiggle the line's content, not its indentation. highlightCode emits one line per "\n"
      // with tags never spanning lines, so wrapping a single line's HTML is safe.
      const [, indent, rest] = lines[i].match(/^([ \t]*)([\s\S]*)$/)!;
      if (rest.trim()) lines[i] = `${indent}<span class="diag-squiggle">${rest}</span>`;
    }
    return lines.join("\n");
  }, [value, lang, errorLine]);

  // ---- Suggestions ----
  function openPopup(code: string, cursor: number, manual: boolean) {
    const ta = taRef.current;
    const result = ta ? getCompletions(code, cursor, lang, manual) : null;
    if (!ta || !result) {
      setPopup(null);
      return;
    }
    const coords = caretCoords(ta, result.from);
    setPopup({ ...result, ...coords, selected: 0, manual });
  }

  function accept(item: Completion) {
    if (!popup) return;
    const next = applyCompletion(value, popup, item);
    setPopup(null);
    setTouched(true);
    onChange(next.code);
    const ta = taRef.current;
    requestAnimationFrame(() => {
      if (ta) ta.selectionStart = ta.selectionEnd = next.cursor;
    });
  }

  // Scrolling or resizing moves the caret; the list follows it rather than closing — on phones the
  // page scrolls by itself while typing (keeping the caret visible, keyboard opening/closing), and
  // a list that vanished on every such scroll would be useless there. It only closes once the
  // caret line has left the screen. The list scrolling its own items is ignored.
  const popupOpen = popup !== null;
  useEffect(() => {
    if (!popupOpen) return;
    const follow = (e: Event) => {
      if (e.target instanceof Node && listRef.current?.contains(e.target)) return;
      const ta = taRef.current;
      setPopup((p) => {
        if (!p || !ta) return p;
        const coords = caretCoords(ta, p.from);
        return coords.lineBottom < 0 || coords.lineTop > window.innerHeight ? null : { ...p, ...coords };
      });
    };
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
    };
  }, [popupOpen]);

  // Keep the highlighted suggestion visible while moving through a long list.
  const selectedIndex = popup?.selected ?? -1;
  useEffect(() => {
    if (selectedIndex >= 0) listRef.current?.children[selectedIndex]?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const next = e.target.value;
    const cursor = e.target.selectionStart;
    const typedOneChar = next.length === value.length + 1;
    const typed = next[cursor - 1];
    onChange(next);
    setTouched(true);

    if (typedOneChar && (isIdentChar(typed) || typed === ".")) openPopup(next, cursor, popup?.manual ?? false);
    else if (popup && next.length < value.length) openPopup(next, cursor, popup.manual); // backspace: re-filter
    else setPopup(null);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    const ta = e.currentTarget;

    if (popup) {
      const count = popup.items.length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const step = e.key === "ArrowDown" ? 1 : -1;
        setPopup({ ...popup, selected: (popup.selected + step + count) % count });
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        accept(popup.items[popup.selected]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setPopup(null);
        return;
      }
      if (["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"].includes(e.key)) setPopup(null);
    }

    if (e.key === " " && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      openPopup(value, ta.selectionStart, true);
      return;
    }

    const { selectionStart: start, selectionEnd: end } = ta;
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
    let edit: Edit | null = null;
    if (e.key === "Tab" && !e.ctrlKey && !e.metaKey) edit = indentSelection(value, start, end, e.shiftKey);
    else if (e.key === "Enter" && plain && !e.shiftKey) edit = smartEnter(value, start, end, lang);
    else if (e.key === "Backspace" && plain) edit = smartBackspace(value, start, end);
    else if (e.key === "/" && (e.ctrlKey || e.metaKey)) edit = toggleComment(value, start, end);
    else if (plain && e.key.length === 1 && "([{\"')]}".includes(e.key)) edit = autoPair(value, start, end, e.key);
    if (edit) {
      e.preventDefault();
      applyEdit(ta, edit);
    }
  }

  /**
   * Applies an edit through the browser's own text insertion (only the part that changed), so it
   * lands in the native undo history (Ctrl+Z) and fires the usual input event.
   */
  function applyEdit(ta: HTMLTextAreaElement, edit: Edit) {
    const old = value;
    const next = edit.value;
    if (next !== old) {
      let a = 0;
      while (a < old.length && a < next.length && old[a] === next[a]) a++;
      let b = 0;
      while (b < old.length - a && b < next.length - a && old[old.length - 1 - b] === next[next.length - 1 - b]) b++;
      const replacement = next.slice(a, next.length - b);
      ta.setSelectionRange(a, old.length - b);
      const ok = replacement
        ? document.execCommand?.("insertText", false, replacement)
        : document.execCommand?.("delete", false);
      if (!ok) {
        onChange(next);
        setTouched(true);
        requestAnimationFrame(() => ta.setSelectionRange(edit.start, edit.end));
        setCaret(edit.start);
        return;
      }
    }
    ta.setSelectionRange(edit.start, edit.end);
    setCaret(edit.start);
  }

  /**
   * Inserts a symbol from the bar at the caret. Goes through the browser's own text insertion
   * (execCommand "insertText") so it lands in the native undo history (Ctrl+Z) and fires the
   * usual input event — suggestions and live errors react exactly as if it had been typed.
   */
  function insertSymbol(key: SymbolKey) {
    const ta = taRef.current;
    if (!ta) return;
    ta.focus();
    const { selectionStart: start, selectionEnd: end } = ta;
    const selected = value.slice(start, end);
    const close = PAIRS[key.insert];
    const text = close ? key.insert + selected + close : key.insert;
    // Caret after the inserted text — or right after the opener when nothing was selected.
    const caret = close && !selected ? start + key.insert.length : start + text.length;

    const inserted = document.execCommand?.("insertText", false, text);
    if (!inserted) {
      // Fallback (very old browsers): direct update, no undo entry.
      onChange(value.slice(0, start) + text + value.slice(end));
      setTouched(true);
      requestAnimationFrame(() => { ta.selectionStart = ta.selectionEnd = caret; });
      return;
    }
    ta.selectionStart = ta.selectionEnd = caret;
  }

  /** Clicking the error message puts the caret at the start of the faulty line. */
  function goToErrorLine() {
    const ta = taRef.current;
    if (!ta || !errorLine) return;
    const lines = value.split("\n");
    const lineIndex = Math.min(errorLine, lines.length) - 1;
    let pos = 0;
    for (let i = 0; i < lineIndex; i++) pos += lines[i].length + 1;
    pos += lines[lineIndex].match(/^[ \t]*/)![0].length;
    ta.focus();
    ta.selectionStart = ta.selectionEnd = pos;
  }

  const activeId = popup ? `${listId}-${popup.selected}` : undefined;
  const placeAbove = popup ? popup.lineBottom + POPUP_MAX_HEIGHT + 8 > window.innerHeight && popup.lineTop > POPUP_MAX_HEIGHT : false;

  return (
    // No font ligatures: JetBrains Mono would draw "!=" as "≠" and "==" as one long bar — a
    // beginner must see exactly the characters to type.
    <div data-code-editor="" className="rounded-[11px] overflow-hidden border [font-variant-ligatures:none]" style={{ borderColor: "var(--editor-line)", background: "var(--editor-bg)" }}>
      {/*
        Line numbers, the highlighted overlay and the (invisible-text) textarea all sit at their
        natural content height here — none of them scrolls on its own. Only THIS wrapper scrolls,
        as one unit, past max-height. Previously the textarea had a fixed height and scrolled
        internally while the gutter/highlight overlay grew to full content height instead — so
        the caret (inside the textarea's own small scrolled viewport) and the visible highlighted
        text (unscrolled, showing everything) drifted apart the moment the code got taller than
        that fixed height. A single shared scroll container removes the two-scroll-positions
        problem entirely instead of trying to keep them in sync via JS.
      */}
      <div className={`flex overflow-y-auto overflow-x-hidden overscroll-contain [scrollbar-width:thin] ${tall ? "min-h-[300px] max-h-[72vh]" : "min-h-[100px] max-h-[60vh]"}`}>
        <div
          aria-hidden="true"
          className={`flex-none py-3.5 pr-2.5 pl-3.5 text-right select-none font-mono leading-[1.65] ${tall ? "text-[14.5px]" : "text-[13.5px]"}`}
          style={{ color: "var(--editor-ink-soft)" }}
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div
              key={i}
              style={
                i + 1 === errorLine
                  ? { color: "var(--editor-err)", fontWeight: 700 }
                  : i + 1 === caretPos.line
                    ? { color: "var(--editor-ink)", fontWeight: 600 }
                    : undefined
              }
            >
              {i + 1}
            </div>
          ))}
        </div>
        <div className="relative flex-1 min-w-0">
          <div
            aria-hidden="true"
            className="absolute left-0 right-0 pointer-events-none"
            style={{
              top: PAD_Y + (caretPos.line - 1) * (tall ? 14.5 : 13.5) * 1.65,
              height: (tall ? 14.5 : 13.5) * 1.65,
              background: "rgba(236, 232, 245, 0.055)",
            }}
          />
          <pre
            ref={preRef}
            aria-hidden="true"
            className={`m-0 py-3.5 px-4 font-mono leading-[1.65] whitespace-pre overflow-hidden absolute inset-0 pointer-events-none ${tall ? "text-[14.5px]" : "text-[13.5px]"}`}
            style={{ color: "var(--editor-ink)" }}
            dangerouslySetInnerHTML={{ __html: highlighted }}
          />
          <textarea
            ref={taRef}
            value={value}
            onChange={handleChange}
            onScroll={syncScrollX}
            onKeyDown={handleKeyDown}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData("text");
              if ((pasted.includes("\n") || pasted.trim().length > 25) && onPasteCode?.(pasted) === false) {
                e.preventDefault();
              }
            }}
            onClick={() => setPopup(null)}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
            onBlur={() => setPopup(null)}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            wrap="off"
            rows={lineCount}
            aria-autocomplete="list"
            aria-controls={popup ? listId : undefined}
            aria-activedescendant={activeId}
            aria-invalid={diagnostic ? true : undefined}
            className={`relative block m-0 py-3.5 px-4 font-mono leading-[1.65] whitespace-pre w-full resize-none outline-none border-none bg-transparent overflow-y-hidden [scrollbar-width:thin] ${tall ? "text-[14.5px]" : "text-[13.5px]"}`}
            style={{ color: "transparent", caretColor: "var(--editor-ink)", scrollbarColor: "var(--editor-ink-soft) transparent" }}
          />
        </div>
      </div>

      {/* Symbol bar: at the bottom of the editor, right under the code — above the error message,
          which comes and goes while typing and would otherwise make the buttons jump. */}
      <div
        role="toolbar"
        aria-label="Symboles"
        // preventDefault keeps the focus (and the phone keyboard) in the editor.
        onMouseDown={(e) => e.preventDefault()}
        className="flex items-center border-t"
        style={{ borderColor: "var(--editor-line)" }}
      >
        <div className="flex flex-1 min-w-0 gap-1 overflow-x-auto px-2 py-1.5 [scrollbar-width:none]">
        {(SYMBOLS[lang] ?? SYMBOLS.python).map((key) => (
          <button
            key={key.insert}
            type="button"
            tabIndex={-1}
            onClick={() => insertSymbol(key)}
            title={key.name}
            aria-label={key.name}
            className="flex-none min-w-[34px] h-[30px] px-2 rounded-md font-mono text-[14px] cursor-pointer border"
            style={{ color: "var(--editor-ink)", borderColor: "var(--editor-line)", background: "rgba(236, 232, 245, 0.05)" }}
          >
            {key.label ?? key.insert}
          </button>
        ))}
        </div>
        <span
          className="hidden sm:inline flex-none border-l px-2.5 font-mono text-[11.5px] whitespace-nowrap"
          style={{ color: "var(--editor-ink-soft)", borderColor: "var(--editor-line)" }}
          title="Raccourcis : Tab / Maj+Tab pour indenter, Ctrl+/ pour commenter, Ctrl+Espace pour les suggestions, Ctrl+Z pour annuler"
        >
          Ligne {caretPos.line} · Col {caretPos.col}
        </span>
      </div>

      <div aria-live="polite">
        {diagnostic && (
          <button
            type="button"
            onClick={goToErrorLine}
            className="w-full flex items-start gap-2 border-t px-3.5 py-2 text-left font-mono text-[12.5px] leading-snug cursor-pointer"
            style={{ borderColor: "var(--editor-line)", color: "var(--editor-err)", background: "transparent" }}
            title={errorLine ? "Aller à la ligne" : undefined}
          >
            <span aria-hidden="true">⚠</span>
            <span>
              {errorLine ? <strong>Ligne {errorLine} — </strong> : null}
              {diagnostic.message}
            </span>
          </button>
        )}
      </div>

      {popup &&
        createPortal(
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label="Suggestions"
            onMouseDown={(e) => e.preventDefault() /* keep focus (and the caret) in the editor */}
            className="fixed z-[200] m-0 p-1 list-none overflow-y-auto rounded-lg border font-mono text-[13px]"
            style={{
              left: Math.max(8, Math.min(popup.left - 4, window.innerWidth - POPUP_WIDTH - 8)),
              ...(placeAbove ? { bottom: window.innerHeight - popup.lineTop + 2 } : { top: popup.lineBottom + 2 }),
              width: POPUP_WIDTH,
              maxWidth: "calc(100vw - 16px)",
              maxHeight: POPUP_MAX_HEIGHT,
              background: "var(--editor-bg)",
              borderColor: "var(--editor-line)",
              color: "var(--editor-ink)",
              boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
            }}
          >
            {popup.items.map((item, i) => {
              const badge = KIND_BADGE[item.kind];
              const selected = i === popup.selected;
              return (
                <li
                  key={`${item.label}-${i}`}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setPopup((p) => (p ? { ...p, selected: i } : p))}
                  onClick={() => accept(item)}
                  className="flex items-center gap-2 rounded-md px-2 py-1 cursor-pointer"
                  style={selected ? { background: "rgba(236, 232, 245, 0.10)" } : undefined}
                >
                  <span
                    aria-label={badge.name}
                    className="flex-none w-[22px] text-center text-[11px] font-bold rounded"
                    style={{ color: badge.color, border: `1px solid ${badge.color}`, opacity: 0.9 }}
                  >
                    {badge.glyph}
                  </span>
                  <span className="whitespace-nowrap">{item.label}</span>
                  {item.detail && (
                    <span className="ml-auto pl-2 truncate font-body text-[11.5px]" style={{ color: "var(--editor-ink-soft)" }}>
                      {item.detail}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>,
          document.body
        )}
    </div>
  );
}
