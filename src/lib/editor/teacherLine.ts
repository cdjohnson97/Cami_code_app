import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";

// La ligne commentée par l'enseignant·e (classe en direct) : surlignée dans l'éditeur de l'élève.

export const setTeacherLine = StateEffect.define<number | null>();

const mark = Decoration.line({ class: "cm-teacher-line" });

export const teacherLine = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(setTeacherLine)) continue;
      if (e.value === null) deco = Decoration.none;
      else {
        const line = tr.state.doc.line(Math.min(Math.max(1, e.value), tr.state.doc.lines));
        deco = Decoration.set([mark.range(line.from)]);
      }
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

/** Surligne la ligne `n` (ou rien avec null) et la fait défiler à l'écran. */
export function showTeacherLine(view: EditorView, n: number | null) {
  const effects: StateEffect<unknown>[] = [setTeacherLine.of(n)];
  if (n !== null) {
    const line = view.state.doc.line(Math.min(Math.max(1, n), view.state.doc.lines));
    effects.push(EditorView.scrollIntoView(line.from, { y: "center" }));
  }
  view.dispatch({ effects });
}
