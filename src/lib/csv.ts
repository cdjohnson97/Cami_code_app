/**
 * Une case de tableur. Les guillemets sont doublés, et un texte qui commence comme une formule (= + - @) est précédé
 * d'une apostrophe : sinon, un·e élève qui se nomme « =LIEN(…) » ferait exécuter une formule chez son ou sa prof.
 */
export function csvCell(value: string | null | undefined): string {
  const s = value ?? "";
  return `"${(/^\s*[=+\-@\t\r]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
}
