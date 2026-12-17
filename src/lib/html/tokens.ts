// Découpage de HTML et de CSS pour les couleurs : l'éditeur (editor/kyaLanguage.ts) et le code affiché (highlight.ts).
export type HtmlState = { mode: "text" | "tag" | "comment" | "css" | "cssComment"; style: boolean };
export type HtmlKind = "keyword" | "string" | "number" | "comment" | "fn" | null;
export const htmlStart = (): HtmlState => ({ mode: "text", style: false });

/** Le morceau au début de `rest` (la fin d'une ligne, jamais vide) : sa longueur (1 au moins) et sa sorte. Avance `s`. */
export function htmlToken(rest: string, s: HtmlState): [length: number, kind: HtmlKind] {
  const len = (re: RegExp) => re.exec(rest)?.[0].length ?? 0;
  const until = (end: string, after: HtmlState["mode"]): [number, HtmlKind] => {
    const i = rest.indexOf(end);
    if (i < 0) return [rest.length, "comment"];
    s.mode = after;
    return [i + end.length, "comment"];
  };
  let n = 0;
  if (s.mode === "comment") return until("-->", "text");
  if (s.mode === "cssComment") return until("*/", "css");
  if (s.mode === "css" && !/^<\/style/i.test(rest)) {
    if (rest.startsWith("/*")) {
      s.mode = "cssComment";
      return until("*/", "css");
    }
    if ((n = len(/^(["']).*?(\1|$)/))) return [n, "string"];
    if ((n = len(/^@[\w-]+/))) return [n, "keyword"];
    if ((n = len(/^[.#]?[a-z][\w-]*(?=[^:;{}]*\{)/i))) return [n, "keyword"];
    if ((n = len(/^-{0,2}[a-z][\w-]*(?=\s*:)/i))) return [n, "fn"];
    if ((n = len(/^(#[0-9a-f]{3,8}\b|\d[\d.]*(px|%|r?em)?)/i))) return [n, "number"];
    return [len(/^[\w-]+/) || 1, null];
  }
  if (s.mode === "tag") {
    if ((n = len(/^\/?>/))) {
      s.mode = s.style ? "css" : "text";
      return [n, "keyword"];
    }
    if ((n = len(/^(["']).*?(\1|$)/))) return [n, "string"];
    if ((n = len(/^[^\s=>"'/]+/))) return [n, "fn"];
    return [1, null];
  }
  if (rest.startsWith("<!--")) {
    s.mode = "comment";
    return until("-->", "text");
  }
  if ((n = len(/^<![^>]*>?/))) return [n, "keyword"];
  if ((n = len(/^<\/?[a-z][\w-]*/i))) {
    s.style = /^<style$/i.test(rest.slice(0, n));
    s.mode = "tag";
    return [n, "keyword"];
  }
  return [len(/^[^<]+/) || 1, null];
}
