"use client";

// L'éditeur de code des exercices, du bac à sable et de l'atelier, sur CodeMirror 6 (2026-12-14).
// Ce que l'élève connaissait reste : barre de symboles (téléphone), « Ligne · Col », message d'erreur
// cliquable, suggestions et blocs du cours (`completions.ts`), erreurs en direct (`diagnostics.ts`),
// Entrée / Tab / Retour arrière / Ctrl+/ intelligents (`editorKeys.ts`), limite de collages.
// CodeMirror ajoute : historique d'annulation fiable, Ctrl+F (chercher / remplacer), plusieurs
// curseurs (Ctrl+D, Alt+clic), repli des blocs, sélection et défilement propres au doigt.
import { useEffect, useRef, useState } from "react";
import { EditorSelection, EditorState, type Extension } from "@codemirror/state";
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  rectangularSelection,
  crosshairCursor,
  highlightSpecialChars,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { HighlightStyle, syntaxHighlighting, bracketMatching, codeFolding, foldGutter, foldKeymap, indentUnit } from "@codemirror/language";
import { autocompletion, acceptCompletion, completionStatus, type Completion as CmCompletion, type CompletionContext } from "@codemirror/autocomplete";
import { linter, type Diagnostic as CmDiagnostic } from "@codemirror/lint";
import { search, searchKeymap, highlightSelectionMatches } from "@codemirror/search";
import { tags } from "@lezer/highlight";
import { showTeacherLine, teacherLine } from "@/lib/editor/teacherLine";
import { applyCompletion, getCompletions, type CompletionKind } from "@/lib/completions";
import { diagnose, type Diagnostic } from "@/lib/diagnostics";
import { autoPair, indentSelection, smartBackspace, smartEnter, toggleComment, type Edit } from "@/lib/editorKeys";
import { blockFolding, kyaLanguage } from "@/lib/editor/kyaLanguage";

// Pause après la dernière frappe avant de revérifier le code.
const DIAGNOSE_DELAY_MS = 450;

// Barre de symboles : les caractères qu'un débutant cherche sur un clavier de téléphone (ou AZERTY).
// Les ouvrants insèrent leur fermant avec le curseur au milieu, ou entourent la sélection.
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
  sql: [
    { insert: "'", name: "apostrophes" }, { insert: "*", name: "étoile" }, { insert: ",", name: "virgule" }, { insert: "(", name: "parenthèses" },
    { insert: "=", name: "égal" }, { insert: "<", name: "inférieur" }, { insert: ">", name: "supérieur" }, { insert: "<>", name: "différent de" },
    { insert: "%", name: "pour cent" }, { insert: ".", name: "point" }, { insert: ";", name: "point-virgule" }, { insert: "_", name: "tiret bas" },
    { insert: "+", name: "plus" }, { insert: "-", name: "moins" },
  ],
  html: [
    INDENT_KEY,
    { insert: "<", name: "inférieur" }, { insert: ">", name: "supérieur" }, { insert: "/", name: "barre" }, { insert: "=", name: "égal" }, { insert: '"', name: "guillemets" },
    { insert: "#", name: "dièse" }, { insert: ".", name: "point" }, { insert: "-", name: "tiret" }, { insert: "{", name: "accolades" }, { insert: ":", name: "deux-points" }, { insert: ";", name: "point-virgule" },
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

// Petite pastille devant chaque suggestion (même code couleur qu'avant).
const KIND_TYPE: Record<CompletionKind, string> = {
  variable: "variable",
  function: "function",
  snippet: "kya-snippet",
  keyword: "keyword",
  method: "method",
};

const highlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: "var(--editor-kw)", fontWeight: "600" },
  { tag: tags.string, color: "var(--editor-str)" },
  { tag: tags.number, color: "var(--editor-num)" },
  { tag: tags.comment, color: "var(--editor-com)", fontStyle: "italic" },
  { tag: tags.function(tags.variableName), color: "var(--editor-fn)" },
]);

function editorTheme(tall: boolean): Extension {
  const size = tall ? "14.5px" : "13.5px";
  return EditorView.theme(
    {
      "&": {
        color: "var(--editor-ink)",
        backgroundColor: "transparent",
        fontSize: size,
        minHeight: tall ? "300px" : "100px",
        maxHeight: tall ? "72vh" : "60vh",
      },
      "&.cm-focused": { outline: "none" },
      ".cm-scroller": {
        fontFamily: "var(--font-mono), ui-monospace, monospace",
        lineHeight: "1.65",
        overscrollBehavior: "contain",
        scrollbarWidth: "thin",
        scrollbarColor: "var(--editor-ink-soft) transparent",
      },
      // Pas de ligatures : JetBrains Mono dessinerait « != » comme « ≠ ».
      ".cm-content": { padding: "14px 0", caretColor: "var(--editor-ink)", fontVariantLigatures: "none" },
      ".cm-line": { padding: "0 16px 0 6px" },
      ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--editor-ink)", borderLeftWidth: "2px" },
      "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection": {
        backgroundColor: "color-mix(in srgb, var(--editor-kw) 28%, transparent) !important",
      },
      ".cm-activeLine": { backgroundColor: "rgba(236, 232, 245, 0.055)" },
      ".cm-line.cm-teacher-line": { backgroundColor: "rgba(232, 144, 42, 0.22)", boxShadow: "inset 3px 0 0 #E8902A" },
      ".cm-gutters": { backgroundColor: "transparent", color: "var(--editor-ink-soft)", border: "none" },
      ".cm-lineNumbers .cm-gutterElement": { padding: "0 4px 0 14px", minWidth: "34px" },
      ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--editor-ink)", fontWeight: "600" },
      ".cm-foldGutter .cm-gutterElement": { padding: "0 4px", cursor: "pointer", opacity: "0.7" },
      ".cm-foldPlaceholder": { backgroundColor: "rgba(236, 232, 245, 0.10)", border: "none", color: "var(--editor-ink-soft)", padding: "0 6px" },
      ".cm-matchingBracket": { backgroundColor: "rgba(236, 232, 245, 0.14)", outline: "1px solid rgba(236, 232, 245, 0.25)" },
      ".cm-selectionMatch": { backgroundColor: "rgba(236, 232, 245, 0.08)" },
      // Erreur en direct : vague rouge sous la ligne fautive.
      ".cm-lintRange-error": {
        backgroundImage: "none",
        textDecoration: "underline wavy var(--editor-err)",
        textDecorationSkipInk: "none",
        textUnderlineOffset: "4px",
      },
      // Bulles (suggestions, erreur au survol) et panneau de recherche, aux couleurs de l'éditeur.
      ".cm-tooltip": {
        backgroundColor: "var(--editor-bg)",
        color: "var(--editor-ink)",
        border: "1px solid var(--editor-line)",
        borderRadius: "8px",
        boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
        overflow: "hidden",
      },
      ".cm-tooltip-autocomplete > ul": { fontFamily: "var(--font-mono), ui-monospace, monospace", fontSize: "13px", maxHeight: "236px" },
      ".cm-tooltip-autocomplete > ul > li": { padding: "3px 8px !important", lineHeight: "1.5" },
      ".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "rgba(236, 232, 245, 0.12)", color: "var(--editor-ink)" },
      ".cm-completionDetail": { color: "var(--editor-ink-soft)", fontStyle: "normal", fontFamily: "var(--font-body, system-ui)", fontSize: "11.5px", marginLeft: "10px" },
      ".cm-completionMatchedText": { textDecoration: "none", color: "var(--editor-kw)", fontWeight: "700" },
      ".cm-completionIcon": { width: "22px", padding: "0", marginRight: "8px", textAlign: "center", fontSize: "11px", fontWeight: "700", borderRadius: "4px", opacity: "0.9" },
      ".cm-completionIcon-variable": { color: "var(--editor-num)", border: "1px solid var(--editor-num)" },
      ".cm-completionIcon-variable:after": { content: "'x'" },
      ".cm-completionIcon-function": { color: "var(--editor-fn)", border: "1px solid var(--editor-fn)" },
      ".cm-completionIcon-function:after": { content: "'ƒ'" },
      ".cm-completionIcon-method": { color: "var(--editor-fn)", border: "1px solid var(--editor-fn)" },
      ".cm-completionIcon-method:after": { content: "'m'" },
      ".cm-completionIcon-keyword": { color: "var(--editor-kw)", border: "1px solid var(--editor-kw)" },
      ".cm-completionIcon-keyword:after": { content: "'k'" },
      ".cm-completionIcon-kya-snippet": { color: "var(--editor-str)", border: "1px solid var(--editor-str)" },
      ".cm-completionIcon-kya-snippet:after": { content: "'{}'" },
      ".cm-diagnostic-error": { borderLeft: "3px solid var(--editor-err)", color: "var(--editor-ink)", fontFamily: "var(--font-mono), monospace", fontSize: "12.5px" },
      ".cm-panels": { backgroundColor: "var(--editor-bg)", color: "var(--editor-ink)", borderColor: "var(--editor-line)" },
      ".cm-panels-bottom": { borderTop: "1px solid var(--editor-line)" },
      ".cm-search": { fontSize: "13px", padding: "6px 10px" },
      ".cm-search input, .cm-search button": { fontSize: "13px" },
      ".cm-textfield": { backgroundColor: "rgba(236, 232, 245, 0.06)", color: "var(--editor-ink)", border: "1px solid var(--editor-line)", borderRadius: "6px", padding: "3px 6px" },
      ".cm-button": { backgroundImage: "none", backgroundColor: "rgba(236, 232, 245, 0.08)", color: "var(--editor-ink)", border: "1px solid var(--editor-line)", borderRadius: "6px" },
      ".cm-searchMatch": { backgroundColor: "color-mix(in srgb, var(--editor-num) 30%, transparent)" },
      ".cm-searchMatch-selected": { backgroundColor: "color-mix(in srgb, var(--editor-num) 55%, transparent)" },
    },
    { dark: true }
  );
}

/** Applique une modification calculée sur tout le texte, en ne remplaçant que la partie qui change
 *  (une seule entrée dans l'historique d'annulation, curseurs et repli préservés ailleurs). */
function applyEdit(view: EditorView, edit: Edit, userEvent = "input") {
  const old = view.state.doc.toString();
  const next = edit.value;
  let a = 0;
  while (a < old.length && a < next.length && old[a] === next[a]) a++;
  let b = 0;
  while (b < old.length - a && b < next.length - a && old[old.length - 1 - b] === next[next.length - 1 - b]) b++;
  view.dispatch({
    changes: next === old ? undefined : { from: a, to: old.length - b, insert: next.slice(a, next.length - b) },
    selection: { anchor: edit.start, head: edit.end },
    scrollIntoView: true,
    userEvent,
  });
  return true;
}

/** Les touches « intelligentes » du cours, seulement avec un seul curseur (sinon, CodeMirror gère). */
function withMainSelection(run: (view: EditorView, doc: string, from: number, to: number) => boolean) {
  return (view: EditorView) => {
    if (view.state.selection.ranges.length > 1) return false;
    const { from, to } = view.state.selection.main;
    return run(view, view.state.doc.toString(), from, to);
  };
}

export function CodeEditor({
  value,
  onChange,
  lang,
  onPasteCode,
  prelude,
  tall = false,
  markLine = null,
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
  /** Ligne commentée par l'enseignant·e (classe en direct) : surlignée. */
  markLine?: number | null;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  // Les rappels changent à chaque rendu : l'éditeur, créé une fois, les lit ici.
  const onChangeRef = useRef(onChange);
  const onPasteRef = useRef(onPasteCode);
  useEffect(() => {
    onChangeRef.current = onChange;
    onPasteRef.current = onPasteCode;
  });
  // Les erreurs n'apparaissent qu'une fois que l'élève a tapé : un énoncé de départ à trous ne doit
  // pas l'accueillir en rouge.
  const touchedRef = useRef(false);
  const [caret, setCaret] = useState({ line: 1, col: 1 });
  const [diagnostic, setDiagnostic] = useState<Diagnostic | null>(null);
  const errorLine = diagnostic?.line ?? null;

  // ---- Création de l'éditeur (refaite si le langage, le prélude ou la taille change) ----
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const completionSource = (ctx: CompletionContext) => {
      const code = ctx.state.doc.toString();
      const res = getCompletions(code, ctx.pos, lang, ctx.explicit);
      if (!res) return null;
      return {
        from: res.from,
        to: res.to,
        filter: false,
        options: res.items.map(
          (item): CmCompletion => ({
            label: item.label,
            detail: item.detail,
            type: KIND_TYPE[item.kind],
            apply: (view, _c, from, to) => {
              const next = applyCompletion(view.state.doc.toString(), { from, to, items: [] }, item);
              applyEdit(view, { value: next.code, start: next.cursor, end: next.cursor }, "input.complete");
            },
          })
        ),
      };
    };

    const lintSource = (view: EditorView): CmDiagnostic[] => {
      if (!touchedRef.current) return [];
      const d = diagnose(view.state.doc.toString(), lang, prelude);
      setDiagnostic(d);
      if (!d?.line || d.line > view.state.doc.lines) return [];
      const line = view.state.doc.line(d.line);
      const indent = line.text.match(/^[ \t]*/)![0].length;
      const from = Math.min(line.from + indent, line.to);
      return [{ from, to: Math.max(line.to, from), severity: "error", message: d.message }];
    };

    const view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: value,
        extensions: [
          teacherLine,
          lineNumbers(),
          foldGutter({ openText: "▾", closedText: "▸" }),
          highlightActiveLineGutter(),
          highlightSpecialChars(),
          history(),
          codeFolding(),
          drawSelection(),
          EditorState.allowMultipleSelections.of(true),
          rectangularSelection(),
          crosshairCursor(),
          highlightActiveLine(),
          highlightSelectionMatches(),
          bracketMatching(),
          indentUnit.of("    "),
          EditorState.tabSize.of(4),
          kyaLanguage(lang),
          blockFolding(lang),
          syntaxHighlighting(highlightStyle),
          autocompletion({ override: [completionSource], icons: true, closeOnBlur: true, maxRenderedOptions: 12 }),
          linter(lintSource, { delay: DIAGNOSE_DELAY_MS }),
          search({ top: false }),
          keymap.of([
            { key: "Tab", run: (v) => completionStatus(v.state) === "active" && acceptCompletion(v) },
            { key: "Tab", run: withMainSelection((v, doc, from, to) => applyEdit(v, indentSelection(doc, from, to, false))) },
            { key: "Shift-Tab", run: withMainSelection((v, doc, from, to) => applyEdit(v, indentSelection(doc, from, to, true))) },
            { key: "Enter", run: withMainSelection((v, doc, from, to) => applyEdit(v, smartEnter(doc, from, to, lang))) },
            {
              key: "Backspace",
              run: withMainSelection((v, doc, from, to) => {
                const edit = smartBackspace(doc, from, to);
                return edit ? applyEdit(v, edit, "delete") : false;
              }),
            },
            { key: "Mod-/", run: withMainSelection((v, doc, from, to) => lang !== "html" && applyEdit(v, toggleComment(doc, from, to, lang === "sql" ? "--" : "#"))) },
            ...foldKeymap,
            ...searchKeymap,
            ...historyKeymap,
            ...defaultKeymap,
          ]),
          // ( [ { " ' se ferment tout seuls, et taper le fermant le saute (règles de `editorKeys`).
          EditorView.inputHandler.of((v, from, to, text) => {
            if (text.length !== 1 || !"([{\"')]}".includes(text) || v.state.selection.ranges.length > 1) return false;
            const edit = autoPair(v.state.doc.toString(), from, to, text);
            return edit ? applyEdit(v, edit, "input.type") : false;
          }),
          EditorView.domEventHandlers({
            paste(e) {
              const pasted = e.clipboardData?.getData("text") ?? "";
              if ((pasted.includes("\n") || pasted.trim().length > 25) && onPasteRef.current?.(pasted) === false) {
                e.preventDefault();
                return true;
              }
              return false;
            },
          }),
          EditorView.contentAttributes.of({
            "aria-label": lang === "pseudo" ? "Éditeur de pseudocode" : lang === "sql" ? "Éditeur SQL" : lang === "html" ? "Éditeur HTML" : "Éditeur Python",
            autocapitalize: "off",
            autocorrect: "off",
            spellcheck: "false",
          }),
          EditorView.updateListener.of((u) => {
            if (u.selectionSet || u.docChanged) {
              const head = u.state.selection.main.head;
              const line = u.state.doc.lineAt(head);
              setCaret({ line: line.number, col: head - line.from + 1 });
            }
            if (!u.docChanged) return;
            const fromUser = u.transactions.some((t) => t.isUserEvent("input") || t.isUserEvent("delete") || t.isUserEvent("undo") || t.isUserEvent("redo") || t.isUserEvent("move"));
            if (!fromUser) return;
            touchedRef.current = true;
            onChangeRef.current(u.state.doc.toString());
          }),
          editorTheme(tall),
        ],
      }),
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // `value` n'est lu qu'à la création : ensuite, l'effet ci-dessous garde le texte à jour.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, prelude, tall]);

  // ---- Ligne commentée par l'enseignant·e ----
  useEffect(() => {
    const view = viewRef.current;
    if (view) showTeacherLine(view, markLine);
  }, [markLine, lang, prelude, tall]);

  // ---- Texte changé de l'extérieur (Réinitialiser, solution, changement d'exercice) ----
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current === value) return;
    view.dispatch({ changes: { from: 0, to: current.length, insert: value } });
  }, [value]);

  // Plus d'erreur affichée quand le texte est vidé.
  useEffect(() => {
    if (!value.trim()) setDiagnostic(null); // eslint-disable-line react-hooks/set-state-in-effect -- suit le texte reçu
  }, [value]);

  /** Insère un symbole de la barre au curseur (ou entoure la sélection), comme s'il avait été tapé. */
  function insertSymbol(key: SymbolKey) {
    const view = viewRef.current;
    if (!view) return;
    view.focus();
    const close = PAIRS[key.insert];
    view.dispatch(
      view.state.changeByRange((range) => {
        const selected = view.state.sliceDoc(range.from, range.to);
        const text = close ? key.insert + selected + close : key.insert;
        const caretAt = close && !selected ? range.from + key.insert.length : range.from + text.length;
        return { changes: { from: range.from, to: range.to, insert: text }, range: EditorSelection.cursor(caretAt) };
      }),
      { scrollIntoView: true, userEvent: "input.type" }
    );
  }

  /** Cliquer sur le message d'erreur met le curseur au début de la ligne fautive. */
  function goToErrorLine() {
    const view = viewRef.current;
    if (!view || !errorLine) return;
    const line = view.state.doc.line(Math.min(errorLine, view.state.doc.lines));
    const pos = line.from + line.text.match(/^[ \t]*/)![0].length;
    view.focus();
    view.dispatch({ selection: { anchor: pos }, scrollIntoView: true });
  }

  return (
    <div data-code-editor="" className="rounded-[11px] overflow-hidden border [font-variant-ligatures:none]" style={{ borderColor: "var(--editor-line)", background: "var(--editor-bg)" }}>
      <div ref={hostRef} />

      {/* Barre de symboles : en bas de l'éditeur, sous le code, au-dessus du message d'erreur (qui
          apparaît et disparaît et ferait sauter les boutons sinon). */}
      <div
        role="toolbar"
        aria-label="Symboles"
        // preventDefault garde le focus (et le clavier du téléphone) dans l'éditeur.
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
          title="Raccourcis : Tab / Maj+Tab pour indenter, Ctrl+/ pour commenter, Ctrl+Espace pour les suggestions, Ctrl+F pour chercher, Ctrl+D pour sélectionner le mot suivant, Ctrl+Z pour annuler"
        >
          Ligne {caret.line} · Col {caret.col}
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
    </div>
  );
}
