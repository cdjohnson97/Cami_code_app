import type { FoundExercise } from "./core";

// Le panneau à droite de l'exercice : l'énoncé, les indices un par un, et Kya qui réagit au résultat.
// Le HTML de l'énoncé vient du cours (curriculum.ts), pas de l'élève ; tout le reste est échappé.

export type PanelState = {
  hints: number;
  kya?: "run" | "error" | "pass" | "fail" | "hint";
  verdict?: { pass: boolean; message: string };
  output?: string[] | null;
  error?: string | null;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const KYA_SAYS: Record<NonNullable<PanelState["kya"]>, string> = {
  run: "Voilà ce que ton programme affiche. Quand tu es prêt·e, touche « Vérifier ».",
  error: "Oups, le programme s’arrête. Regarde la ligne indiquée, on va trouver ensemble !",
  pass: "Bravo, c’est validé ! 🌟",
  fail: "Pas encore ! Lis le message, corrige, et réessaie : c’est comme ça qu’on apprend.",
  hint: "Voici un indice. Essaie d’abord tout·e seul·e avec ça !",
};

export function renderPanel(p: {
  found: FoundExercise; state: PanelState; done: boolean; signedIn: boolean; kyaSrc: string; cspSource: string;
}): string {
  const { exercise, chapter, lang } = p.found;
  const s = p.state;
  const nonce = Math.random().toString(36).slice(2);
  const says = s.kya ? KYA_SAYS[s.kya] : p.done
    ? "Tu as déjà réussi cet exercice. Tu peux le refaire pour t’entraîner !"
    : "Lis la mission, écris ton code à gauche, puis « Exécuter » (Ctrl+Entrée) et « Vérifier » (Ctrl+Maj+Entrée).";
  const hints = exercise.hints.slice(0, s.hints)
    .map((h, i) => `<li><b>Indice ${i + 1}.</b> ${h.includes("\n") ? `<pre>${esc(h)}</pre>` : esc(h)}</li>`).join("");
  const out = s.error
    ? `<pre class="err">⚠ ${esc(s.error)}</pre>`
    : s.output ? `<pre>${esc(s.output.length ? s.output.join("\n") : "(pas de sortie)")}</pre>` : "";

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${p.cspSource}; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 4px 14px 24px; line-height: 1.55; }
  .kya { display: flex; gap: 12px; align-items: flex-start; margin: 10px 0 16px; }
  .kya img { width: 56px; height: 56px; flex: none; }
  .bubble { background: var(--vscode-editorWidget-background); border: 1px solid var(--vscode-editorWidget-border, transparent); border-radius: 12px; padding: 10px 12px; }
  .chap { opacity: .7; font-size: 12px; margin: 0; }
  h1 { font-size: 18px; margin: 2px 0 10px; }
  code { font-family: var(--vscode-editor-font-family); background: var(--vscode-textCodeBlock-background); padding: 1px 4px; border-radius: 4px; }
  pre { font-family: var(--vscode-editor-font-family); background: var(--vscode-textCodeBlock-background); padding: 8px 10px; border-radius: 8px; white-space: pre-wrap; }
  pre.err { color: var(--vscode-errorForeground); }
  .verdict { border-radius: 10px; padding: 10px 12px; margin: 12px 0; }
  .ok { background: color-mix(in srgb, var(--vscode-testing-iconPassed) 18%, transparent); }
  .ko { background: color-mix(in srgb, var(--vscode-errorForeground) 15%, transparent); }
  .bar { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0; }
  button { font: inherit; border: 0; border-radius: 6px; padding: 6px 12px; cursor: pointer; color: var(--vscode-button-foreground); background: var(--vscode-button-background); }
  button.sec { color: var(--vscode-button-secondaryForeground); background: var(--vscode-button-secondaryBackground); }
  ul { padding-left: 18px; }
  .note { font-size: 12px; opacity: .75; }
</style></head><body>
  <div class="kya"><img src="${p.kyaSrc}" alt=""><div class="bubble">${esc(says)}</div></div>
  <p class="chap">${esc(chapter.title)} · ${lang === "pseudo" ? "pseudocode" : "Python"}${p.done ? " · ✓ réussi" : ""}</p>
  <h1>${esc(exercise.title)}</h1>
  <div>${exercise.instr}</div>
  <div class="bar">
    <button data-m="run">▶ Exécuter</button>
    <button data-m="check">✓ Vérifier</button>
    ${s.hints < exercise.hints.length ? `<button class="sec" data-m="hint">💡 Un indice (${exercise.hints.length - s.hints})</button>` : ""}
    <button class="sec" data-m="reset">↺ Énoncé de départ</button>
  </div>
  ${s.verdict ? `<div class="verdict ${s.verdict.pass ? "ok" : "ko"}">${s.verdict.pass ? "✅" : "❌"} ${esc(s.verdict.message)}</div>` : ""}
  ${out}
  ${hints ? `<ul>${hints}</ul>` : ""}
  <p class="note">${p.signedIn ? "Ta progression est synchronisée avec ton compte KyaCode." : `Sans compte, ta progression reste sur cet ordinateur. <a href="#" data-m="signIn">Se connecter</a>`}</p>
  <p class="note">Un assistant d’intelligence artificielle dans VS Code ? Essaie d’abord sans lui : c’est toi qui dois apprendre.</p>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-m]");
    if (!t) return;
    e.preventDefault();
    vscode.postMessage({ type: t.dataset.m });
  });
</script>
</body></html>`;
}
