// Pont entre le parcours (page web, isolée) et le logiciel : seulement ce dont le parcours a besoin
// (voir src/lib/plateforme.ts, interface PontNatif). Aucun accès à Node depuis la page.
const { contextBridge, ipcRenderer } = require("electron");

const arg = (nom) => (process.argv.find((a) => a.startsWith(`--${nom}=`)) || "").slice(nom.length + 3);

contextBridge.exposeInMainWorld("kyacodeNatif", {
  plateforme: "electron",
  serveur: arg("kyacode-serveur"),
  lireJeton: () => ipcRenderer.invoke("kyacode:jeton:lire"),
  ecrireJeton: (jeton) => ipcRenderer.invoke("kyacode:jeton:ecrire", jeton ?? null),
  ouvrirExterne: (url) => ipcRenderer.invoke("kyacode:externe", String(url)),
  surConnexion: (rappel) => {
    const f = (_e, code) => rappel(String(code));
    ipcRenderer.on("kyacode:connexion", f);
    ipcRenderer.send("kyacode:pret"); // un code reçu au lancement attend que la page écoute
    return () => ipcRenderer.removeListener("kyacode:connexion", f);
  },
  programmerRappels: (rappels) => ipcRenderer.invoke("kyacode:rappels", rappels),
  surEspace: (rappel) => {
    const f = (_e, m) => rappel(m);
    ipcRenderer.on("kyacode:espace", f);
    return () => ipcRenderer.removeListener("kyacode:espace", f);
  },
  version: () => arg("kyacode-version"),
  couleursBarre: (fond, texte) => ipcRenderer.send("kyacode:barre", { fond: String(fond), texte: String(texte) }),
});
