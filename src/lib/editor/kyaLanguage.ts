// Le pseudocode du cours et le Python du moteur, pour CodeMirror (2026-12-14). Même découpage que
// `highlight.ts` (mots-clés, chaînes, nombres, commentaires, appels de fonction), donc mêmes couleurs
// que le code affiché ailleurs dans l'appli (tableau de bord, détail d'un élève…).
import { StreamLanguage, foldService, type StreamParser } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { opensBlock } from "@/lib/editorKeys";

import { htmlStart, htmlToken, type HtmlState } from "@/lib/html/tokens";
import { SQL_KEYWORDS } from "@/lib/sql/engine";

const KEYWORDS: Record<string, Set<string>> = {
  pseudo: new Set(["SI","ALORS","SINON","SINONSI","FINSI","TANTQUE","TANT","QUE","FINTANTQUE","POUR","DE","A","PAS","FINPOUR","FONCTION","RETOURNER","FINFONCTION","VRAI","FAUX","RIEN","ET","OU","NON","VARIABLE","AFFICHER"]),
  python: new Set(["def","if","elif","else","while","for","in","range","return","True","False","None","and","or","not","print","class","break","continue","self","import"]),
  sql: new Set(SQL_KEYWORDS),
};

const WORD_START = /[A-Za-zÀ-ÖØ-öø-ÿ_]/;
const WORD = /[A-Za-zÀ-ÖØ-öø-ÿ0-9_]*/;

function parser(lang: string): StreamParser<null> {
  const kws = KEYWORDS[lang] ?? KEYWORDS.python;
  const sql = lang === "sql";
  return {
    name: lang === "pseudo" ? "pseudocode" : lang,
    startState: () => null,
    token(stream) {
      const c = stream.peek();
      if (sql ? stream.match("--", false) : c === "#") {
        stream.skipToEnd();
        return "comment";
      }
      if (c === '"' || c === "'") {
        stream.next();
        let ch: string | void;
        while ((ch = stream.next()) != null) {
          if (ch === "\\" && !sql) stream.next();
          else if (ch === c) break;
        }
        return "string";
      }
      if (stream.match(/^[0-9][0-9.]*/)) return "number";
      if (c && WORD_START.test(c)) {
        stream.next();
        stream.match(WORD);
        const word = stream.current();
        if (kws.has(sql ? word.toUpperCase() : word)) return "keyword";
        return stream.peek() === "(" ? "fn" : null;
      }
      stream.next();
      return null;
    },
    tokenTable: { fn: tags.function(tags.variableName) },
    languageData: { commentTokens: { line: sql ? "--" : "#" } },
  };
}

/** HTML et CSS : le découpage est dans lib/html/tokens.ts. */
const htmlParser: StreamParser<HtmlState> = {
  name: "html",
  startState: htmlStart,
  copyState: (s) => ({ ...s }),
  token(stream, state) {
    const [n, kind] = htmlToken(stream.string.slice(stream.pos), state);
    stream.pos += n;
    return kind;
  },
  tokenTable: { fn: tags.function(tags.variableName) },
};

const cache: Record<string, StreamLanguage<null> | StreamLanguage<HtmlState>> = {};
export function kyaLanguage(lang: string) {
  return (cache[lang] ??= lang === "html" ? StreamLanguage.define(htmlParser) : StreamLanguage.define(parser(lang)));
}

/** Replier un bloc : de la ligne qui l'ouvre (`:` ou `SI … ALORS`…) jusqu'à la dernière ligne plus indentée. */
export function blockFolding(lang: string) {
  return foldService.of((state, lineStart, lineEnd) => {
    const line = state.doc.lineAt(lineStart);
    if (!opensBlock(line.text, lang)) return null;
    const indent = line.text.match(/^[ \t]*/)![0].length;
    let last = line.number;
    for (let n = line.number + 1; n <= state.doc.lines; n++) {
      const text = state.doc.line(n).text;
      if (!text.trim()) continue;
      if (text.match(/^[ \t]*/)![0].length <= indent) break;
      last = n;
    }
    return last > line.number ? { from: lineEnd, to: state.doc.line(last).to } : null;
  });
}
