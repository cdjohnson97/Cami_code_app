import { describe, expect, it } from "vitest";
import { autoPair, caretPosition, indentSelection, opensBlock, smartBackspace, smartEnter, toggleComment } from "@/lib/editorKeys";

describe("raccourcis de l'éditeur", () => {
  it("Entrée garde l'indentation et l'augmente après un bloc", () => {
    expect(smartEnter("if x:", 5, 5, "python").value).toBe("if x:\n    ");
    expect(smartEnter("    y = 1", 9, 9, "python").value).toBe("    y = 1\n    ");
    expect(smartEnter("POUR i DE 1 A 3", 15, 15, "pseudo").value).toBe("POUR i DE 1 A 3\n    ");
    expect(smartEnter("SI a > 1 ALORS", 14, 14, "pseudo").value).toBe("SI a > 1 ALORS\n    ");
  });
  it("Entrée revient en arrière après return", () => {
    const v = "def f():\n    return 1";
    expect(smartEnter(v, v.length, v.length, "python").value).toBe(v + "\n");
  });
  it("reconnaît les débuts de bloc", () => {
    expect(opensBlock("TANT QUE n > 1", "pseudo")).toBe(true);
    expect(opensBlock("AFFICHER(1)", "pseudo")).toBe(false);
    expect(opensBlock("for i in range(3):  # boucle", "python")).toBe(true);
  });
  it("Tab et Maj+Tab indentent et désindentent plusieurs lignes", () => {
    const v = "a\nb";
    const ind = indentSelection(v, 0, 3, false);
    expect(ind.value).toBe("    a\n    b");
    expect(indentSelection(ind.value, ind.start, ind.end, true).value).toBe("a\nb");
    expect(indentSelection("x", 1, 1, false)).toEqual({ value: "x    ", start: 5, end: 5 });
  });
  it("Retour arrière enlève un niveau d'indentation, ou une paire vide", () => {
    expect(smartBackspace("        ", 8, 8)!.value).toBe("    ");
    expect(smartBackspace("f()", 2, 2)!.value).toBe("f");
    expect(smartBackspace("ab", 2, 2)).toBeNull();
  });
  it("ferme les parenthèses et les guillemets", () => {
    expect(autoPair("print", 5, 5, "(")).toEqual({ value: "print()", start: 6, end: 6 });
    expect(autoPair("f()", 2, 2, ")")).toEqual({ value: "f()", start: 3, end: 3 });
    expect(autoPair("x = ", 4, 4, '"')!.value).toBe('x = ""');
    expect(autoPair("l", 1, 1, "'")).toBeNull(); // l'apostrophe d'un mot
    expect(autoPair("(x", 0, 0, "(")).toBeNull();
    expect(autoPair("a b", 0, 1, "(")!.value).toBe("(a) b");
  });
  it("Ctrl+/ commente puis décommente", () => {
    const c = toggleComment("x = 1\n    y = 2", 0, 14);
    expect(c.value).toBe("# x = 1\n    # y = 2");
    expect(toggleComment(c.value, 0, c.value.length).value).toBe("x = 1\n    y = 2");
  });
  it("donne la ligne et la colonne du curseur", () => {
    expect(caretPosition("ab\ncd", 4)).toEqual({ line: 2, col: 2 });
  });
});
