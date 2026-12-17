// Page du site (espace classe, prof, admin) affichée dans la fenêtre du logiciel par electron/main.cjs. Elle n'a pas le pont
// du parcours (ni jeton, ni fichiers) : elle sait seulement qu'elle est dans le logiciel, et suit son thème.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("kyacodeEspace", true);

const CLE = "cami_state_v1"; // useAppStore : le thème y est lu par useStandaloneApp
let theme = null;
try {
  theme = ipcRenderer.sendSync("kyacode:espace:theme");
  const garde = JSON.parse(localStorage.getItem(CLE) || "null") || { state: {}, version: 0 };
  localStorage.setItem(CLE, JSON.stringify({ ...garde, state: { ...garde.state, theme } }));
} catch {
  /* page d'attente (data:) : pas de stockage */
}

window.addEventListener("DOMContentLoaded", () => {
  const racine = document.documentElement;
  new MutationObserver(() => {
    const t = racine.getAttribute("data-theme");
    if ((t !== "dark" && t !== "light") || t === theme) return;
    theme = t;
    ipcRenderer.send("kyacode:espace:theme", t);
  }).observe(racine, { attributes: true, attributeFilter: ["data-theme"] });
});

// Un lien qui sort de l'espace (« Cours », un exercice…) : c'est le logiciel qui ouvre la bonne page. Sans ça, le parcours
// du site se chargerait ici un instant, à côté de celui du logiciel.
window.addEventListener(
  "click",
  (e) => {
    const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
    if (!a || e.button !== 0 || a.hasAttribute("download") || a.target === "_blank") return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || !ipcRenderer.sendSync("kyacode:espace:sort", u.href)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  },
  true,
);
