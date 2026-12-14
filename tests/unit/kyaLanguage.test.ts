import { describe, expect, it } from "vitest";
import { EditorState } from "@codemirror/state";
import { foldable } from "@codemirror/language";
import { blockFolding, kyaLanguage } from "@/lib/editor/kyaLanguage";

function foldOf(doc: string, lang: string, lineNumber: number) {
  const state = EditorState.create({ doc, extensions: [kyaLanguage(lang), blockFolding(lang)] });
  const line = state.doc.line(lineNumber);
  const range = foldable(state, line.from, line.to);
  return range ? state.sliceDoc(range.from, range.to) : null;
}

describe("repli des blocs dans l'éditeur", () => {
  it("replie un bloc Python jusqu'à sa dernière ligne indentée", () => {
    const doc = "for i in range(3):\n    print(i)\n    total = i\nprint(total)";
    expect(foldOf(doc, "python", 1)).toBe("\n    print(i)\n    total = i");
  });

  it("replie un SI du pseudocode sans emporter le FINSI", () => {
    const doc = "SI x > 3 ALORS\n    AFFICHER(x)\nFINSI";
    expect(foldOf(doc, "pseudo", 1)).toBe("\n    AFFICHER(x)");
  });

  it("ne replie pas une ligne qui n'ouvre pas de bloc, ni un bloc vide", () => {
    expect(foldOf("x = 1\ny = 2", "python", 1)).toBeNull();
    expect(foldOf("if x:\nprint(x)", "python", 1)).toBeNull();
  });
});
