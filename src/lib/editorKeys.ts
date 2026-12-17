// Pure text edits behind the code editor's keyboard shortcuts (CodeEditor applies them through the
// browser's own text insertion, so Ctrl+Z still works). Each function takes the text and the
// selection, and returns the new text and selection — or null when the key should behave normally.

export type Edit = { value: string; start: number; end: number };

const INDENT = "    ";
const PAIRS: Record<string, string> = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'" };
const CLOSERS = new Set([")", "]", "}"]);

const lineStartOf = (v: string, pos: number) => v.lastIndexOf("\n", pos - 1) + 1;
const lineEndOf = (v: string, pos: number) => {
  const i = v.indexOf("\n", pos);
  return i === -1 ? v.length : i;
};

/** A line that opens a block: the next line goes one level deeper. */
export function opensBlock(line: string, lang: string): boolean {
  if (lang === "sql") return line.trimEnd().endsWith("(");
  if (lang === "html") {
    const open = /<([a-z][\w-]*)(\s[^<>]*)?>$/i.exec(line.trimEnd());
    return line.trimEnd().endsWith("{") || (!!open && !/^(img|br|hr|input|meta|link)$/i.test(open[1]));
  }
  const t = line.replace(/#.*$/, "").trim();
  if (!t) return false;
  if (lang === "pseudo") {
    return /^(SI\b.*\bALORS|SINON(\s+SI\b.*\bALORS)?|POUR\b.*|TANT\s*QUE\b.*|FONCTION\b.*|REPETER)$/.test(t);
  }
  return t.endsWith(":");
}

/** A Python line after which the block is over (return, break…): the next line goes one level up. */
function endsBlock(line: string, lang: string): boolean {
  if (lang === "sql" || lang === "html") return false;
  if (lang === "pseudo") return /^\s*RETOURNER\b/.test(line);
  return /^\s*(return\b|break$|continue$|pass$|raise\b)/.test(line.replace(/#.*$/, "").trimEnd());
}

/** Enter: keep the indentation, one level more after a block opener, one less after return/break. */
export function smartEnter(v: string, start: number, end: number, lang: string): Edit {
  const ls = lineStartOf(v, start);
  const line = v.slice(ls, start);
  let indent = line.match(/^[ \t]*/)![0];
  // HTML : entre <ul> et </ul> (ou { et }), la fermeture passe à la ligne d'après.
  if (lang === "html" && opensBlock(line, lang) && /^(<\/|\})/.test(v.slice(end))) {
    const at = start + 1 + indent.length + INDENT.length;
    return { value: `${v.slice(0, start)}\n${indent}${INDENT}\n${indent}${v.slice(end)}`, start: at, end: at };
  }
  if (opensBlock(line, lang)) indent += INDENT;
  else if (endsBlock(line, lang) && indent.length >= INDENT.length) indent = indent.slice(INDENT.length);
  const insert = "\n" + indent;
  const pos = start + insert.length;
  return { value: v.slice(0, start) + insert + v.slice(end), start: pos, end: pos };
}

/** Tab / Shift+Tab: indent or dedent every selected line (or insert 4 spaces at the caret). */
export function indentSelection(v: string, start: number, end: number, dedent: boolean): Edit {
  if (!dedent && start === end) {
    return { value: v.slice(0, start) + INDENT + v.slice(end), start: start + 4, end: start + 4 };
  }
  const from = lineStartOf(v, start);
  // a selection ending right at the start of a line doesn't include that line
  const lastPos = end > start && v[end - 1] === "\n" ? end - 1 : end;
  const to = lineEndOf(v, lastPos);
  const lines = v.slice(from, to).split("\n");
  let firstDelta = 0;
  let total = 0;
  const out = lines.map((l, i) => {
    if (dedent) {
      const n = Math.min(l.match(/^ */)![0].length, 4);
      if (i === 0) firstDelta = -n;
      total -= n;
      return l.slice(n);
    }
    if (i === 0) firstDelta = 4;
    total += 4;
    return INDENT + l;
  });
  const value = v.slice(0, from) + out.join("\n") + v.slice(to);
  const newStart = Math.max(from, start + firstDelta);
  return { value, start: start === end ? newStart : newStart, end: start === end ? newStart : end + total };
}

/** Backspace in the indentation removes a whole level; between an empty pair, removes both. */
export function smartBackspace(v: string, start: number, end: number): Edit | null {
  if (start !== end || start === 0) return null;
  const before = v[start - 1];
  const after = v[start];
  if (PAIRS[before] && PAIRS[before] === after) {
    return { value: v.slice(0, start - 1) + v.slice(start + 1), start: start - 1, end: start - 1 };
  }
  const ls = lineStartOf(v, start);
  const head = v.slice(ls, start);
  if (head.length > 0 && /^ +$/.test(head)) {
    const n = head.length % 4 || 4;
    return { value: v.slice(0, start - n) + v.slice(start), start: start - n, end: start - n };
  }
  return null;
}

/** Typing ( [ { " ' adds the closing character; typing a closer that is already there steps over it. */
export function autoPair(v: string, start: number, end: number, ch: string): Edit | null {
  const next = v[end] ?? "";
  if ((CLOSERS.has(ch) || ch === '"' || ch === "'") && start === end && next === ch) {
    return { value: v, start: start + 1, end: start + 1 };
  }
  const close = PAIRS[ch];
  if (!close) return null;
  const selected = v.slice(start, end);
  if (selected) {
    return { value: v.slice(0, start) + ch + selected + close + v.slice(end), start: start + 1, end: end + 1 };
  }
  // only when nothing is glued after the caret (so "(x" stays as typed)
  if (next && !/[\s)\]},:]/.test(next)) return null;
  if (ch === '"' || ch === "'") {
    const prev = v[start - 1] ?? "";
    if (/[\w"']/.test(prev)) return null; // an apostrophe in a word, or the end of a string
  }
  return { value: v.slice(0, start) + ch + close + v.slice(end), start: start + 1, end: start + 1 };
}

/** Ctrl+/ : comment or uncomment the selected lines with "# ". */
export function toggleComment(v: string, start: number, end: number, mark = "#"): Edit {
  const from = lineStartOf(v, start);
  const lastPos = end > start && v[end - 1] === "\n" ? end - 1 : end;
  const to = lineEndOf(v, lastPos);
  const lines = v.slice(from, to).split("\n");
  const filled = lines.filter((l) => l.trim());
  const uncomment = filled.length > 0 && filled.every((l) => l.trimStart().startsWith(mark));
  let firstDelta = 0;
  let total = 0;
  const out = lines.map((l, i) => {
    if (!l.trim()) return l;
    const ind = l.match(/^\s*/)![0];
    if (uncomment) {
      const rest = l.slice(ind.length).slice(mark.length).replace(/^ /, "");
      const d = rest.length + ind.length - l.length;
      if (i === 0) firstDelta = d;
      total += d;
      return ind + rest;
    }
    if (i === 0) firstDelta = 2;
    total += 2;
    return ind + "# " + l.slice(ind.length);
  });
  const value = v.slice(0, from) + out.join("\n") + v.slice(to);
  const s = Math.max(from, start + firstDelta);
  return { value, start: s, end: start === end ? s : Math.max(s, end + total) };
}

/** Line and column (from 1) of a caret position. */
export function caretPosition(v: string, pos: number) {
  const before = v.slice(0, pos);
  return { line: before.split("\n").length, col: pos - before.lastIndexOf("\n") };
}
