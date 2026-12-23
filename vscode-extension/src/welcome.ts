import * as vscode from "vscode";

// La page « Bienvenue » qui s'ouvre à la connexion : comment se servir de KyaCode dans VS Code, pour un·e prof ou un·e
// élève. Du HTML sans script : les boutons sont des liens `command:`, limités à la liste ci-dessous.

const COMMANDS = ["kyacode.resume", "kyacode.sync", "kyacode.giveExercise", "kyacode.writeExercise", "kyacode.newDraft", "kyacode.eleves.focus", "kyacode.donner.focus", "kyacode.devoirs.focus", "kyacode.mesDevoirs.focus", "kyacode.exercices.focus"];
const ctrl = process.platform === "darwin" ? "⌘" : "Ctrl";
const maj = process.platform === "darwin" ? "⇧" : "Maj";
const key = (...k: string[]) => k.map((x) => `<kbd>${x}</kbd>`).join(" + ");
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

type Step = { title: string; text: string; action?: [command: string, label: string] };

const TEACHER: Step[] = [
  { title: "Suis tes élèves en direct", text: "Dans la colonne de gauche, « Mes élèves en direct » montre qui travaille et qui semble bloqué (le triangle orange). Clique sur un nom : son code s’ouvre et se met à jour tout seul.", action: ["kyacode.eleves.focus", "Voir mes élèves"] },
  { title: "Aide un élève sur une ligne", text: "Dans le code d’un élève, passe la souris à gauche d’une ligne et clique sur le <b>+</b>. Écris ton mot, puis envoie-le : il apparaît chez l’élève, sur la bonne ligne." },
  { title: "Essaie un exercice ou le code d’un élève", text: `Le triangle <b>▶</b> à côté d’un exercice en ouvre une copie rien que pour toi. ${key(ctrl, "Entrée")} exécute le code, ${key(ctrl, maj, "Entrée")} le corrige. ${key(ctrl, "Entrée")} marche aussi sur le code d’un élève, sans rien changer chez lui.`, action: ["kyacode.newDraft", "Ouvrir un brouillon"] },
  { title: "Donne un exercice", text: "Clique sur l’avion en papier à côté d’un exercice, choisis la classe, puis la date limite. Tes élèves le reçoivent tout de suite dans leurs devoirs.", action: ["kyacode.giveExercise", "Donner un exercice"] },
  { title: "Vois qui a réussi", text: "« Devoirs donnés » indique, pour chaque élève, si c’est réussi, essayé ou pas commencé.", action: ["kyacode.devoirs.focus", "Voir les devoirs"] },
  { title: "Écris tes propres exercices", text: "Cela se fait sur le site, avec des exemples prêts à reprendre. Ils apparaissent ensuite ici, dans « Mes exercices ».", action: ["kyacode.writeExercise", "Écrire un exercice"] },
];

const STUDENT: Step[] = [
  { title: "Choisis un exercice", text: "Le parcours est dans la colonne de gauche, partie par partie. Un chapitre s’ouvre quand le précédent est terminé.", action: ["kyacode.resume", "Continuer mon parcours"] },
  { title: "Lis l’énoncé à côté de ton code", text: "Kya s’installe à droite avec l’énoncé. Toi, tu écris ton code à gauche. Une erreur est soulignée en rouge pendant que tu tapes." },
  { title: "Exécute, puis vérifie", text: `${key(ctrl, "Entrée")} montre ce que ton programme affiche. ${key(ctrl, maj, "Entrée")} le corrige. Si c’est réussi, l’exercice suivant s’ouvre tout seul.` },
  { title: "Fais tes devoirs", text: "« Mes devoirs » montre ce que ta classe attend de toi, avec la date. Les exercices écrits par ton prof s’ouvrent ici aussi, et il voit quand tu as réussi.", action: ["kyacode.mesDevoirs.focus", "Voir mes devoirs"] },
  { title: "Va plus loin", text: "En bas du parcours : Git, SQL, les sites web, les données et les jeux. Il faut un compte. Ta page, tes graphiques et ton jeu s’affichent à droite. Rien à installer, et tes propres dossiers ne sont jamais touchés." },
  { title: "Écris ton code toi-même", text: "Tu as 5 collages par 24 heures, partagés avec le site. Un bloc écrit par un assistant d’intelligence artificielle compte aussi." },
  { title: "Lis les mots de ton prof", text: "Si ton prof laisse un mot, il arrive dans le panneau de Kya et la ligne devient orange. Le bouton « Répondre » lui envoie ta réponse." },
  { title: "Retrouve tout sur le site", text: "Ta progression est la même ici et sur le site. La discussion et les messages de ta classe sont sur le site.", action: ["kyacode.sync", "Synchroniser maintenant"] },
];

export function welcomeHtml(teacher: boolean, name: string, kya: string, csp: string): string {
  const steps = (teacher ? TEACHER : STUDENT).map((s) => `<li><h2>${s.title}</h2><p>${s.text}</p>${s.action ? `<a class="btn" href="command:${s.action[0]}">${s.action[1]}</a>` : ""}</li>`).join("");
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${csp}; style-src 'unsafe-inline'">
<title>Bienvenue</title><style>
body{font-family:var(--vscode-font-family);color:var(--vscode-foreground);font-size:14px;line-height:1.6;margin:0 auto;max-width:860px;padding:28px 24px 48px}
header{display:flex;gap:20px;align-items:center;margin-bottom:28px}header img{width:88px;height:88px;border-radius:20px}
h1{font-size:26px;line-height:1.25;margin:0 0 4px}header p,li p{margin:0}
ol{list-style:none;margin:0;padding:0;counter-reset:n;display:grid;gap:26px 32px;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr))}
li{counter-increment:n;position:relative;padding-left:44px}
li::before{content:counter(n);position:absolute;left:0;top:0;width:30px;height:30px;line-height:30px;text-align:center;border-radius:50%;font-weight:700;background:#014F86;color:#fff}
h2{font-size:16px;line-height:30px;margin:0 0 2px}
.btn{display:inline-block;margin-top:10px;padding:5px 14px;border-radius:4px;text-decoration:none;background:var(--vscode-button-background);color:var(--vscode-button-foreground)}
.btn:hover{background:var(--vscode-button-hoverBackground)}.btn:focus-visible{outline:2px solid var(--vscode-focusBorder);outline-offset:2px}
kbd{font-family:inherit;font-size:12px;padding:1px 6px;border:1px solid var(--vscode-widget-border,var(--vscode-contrastBorder,#8886));border-radius:4px;background:var(--vscode-keybindingLabel-background)}
footer{margin-top:32px;opacity:.85}</style></head><body>
<header><img src="${kya}" alt="Kya"><div><h1>Bienvenue${name ? `, ${esc(name)}` : ""} !</h1><p>${teacher ? "Voici ton espace prof dans VS Code : tes élèves, tes exercices et leurs devoirs." : "Je suis Kya. Voici comment suivre ton parcours KyaCode dans VS Code."}</p></div></header>
<ol>${steps}</ol><footer>Pour revoir cette page : le bouton <b>?</b> en haut de la colonne KyaCode.</footer></body></html>`;
}

let panel: vscode.WebviewPanel | undefined;
export function showWelcome(extensionUri: vscode.Uri, teacher: boolean, name: string): vscode.WebviewPanel {
  const media = vscode.Uri.joinPath(extensionUri, "media");
  if (panel) panel.reveal(vscode.ViewColumn.One);
  else {
    panel = vscode.window.createWebviewPanel("kyacode.bienvenue", "Bienvenue sur KyaCode", vscode.ViewColumn.One, { enableCommandUris: COMMANDS, localResourceRoots: [media] });
    panel.iconPath = vscode.Uri.joinPath(media, "icon.png");
    panel.onDidDispose(() => (panel = undefined));
  }
  panel.webview.html = welcomeHtml(teacher, name, panel.webview.asWebviewUri(vscode.Uri.joinPath(media, "icon.png")).toString(), panel.webview.cspSource);
  return panel;
}
