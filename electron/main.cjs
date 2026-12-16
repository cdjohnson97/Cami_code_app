// KyaCode pour Windows (Electron). Le parcours est embarqué (dist-embarque/, construit par Vite à partir du même
// src/ que le site) et servi sous app://kyacode ; les comptes et les classes restent sur le serveur (Render),
// joints avec un jeton d'appareil de 90 jours. Voir docs/superpowers/specs/2026-12-12-applis-bureau-mobile-design.md.
const { app, BrowserWindow, Menu, Notification, Tray, ipcMain, nativeImage, net, protocol, safeStorage, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const SERVEUR = (process.env.KYACODE_API || "https://cami-ze8d.onrender.com").replace(/\/$/, "");
const ORIGINE = "app://kyacode";
const DIST = app.isPackaged ? path.join(process.resourcesPath, "dist-embarque") : path.join(__dirname, "..", "dist-embarque");
// Pas `u.origin` : pour un schéma à nous (app:), Node répond "null", et le logiciel bloquait son propre rechargement.
const chezNous = (u) => u.protocol === "app:" && u.host === "kyacode";
const ICONE = path.join(DIST, "icons", "icon-192.png");

let fenetre = null;
let tray = null;
let codeEnAttente = null;
let pagePrete = false; // la page écoute kyacode:connexion
let quitter = false;
const minuteries = new Map();

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

// ---------- une seule fenêtre, et le lien kyacode://auth?code=… qui revient du navigateur ----------
// La seconde copie (celle que le navigateur lance avec le lien) transmet le lien et s'arrête net : app.quit() la
// laissait continuer un instant, assez pour ouvrir une fenêtre et utiliser elle-même le code de connexion.
if (!app.requestSingleInstanceLock()) app.exit(0);
// Un essai (KYACODE_ESSAI) ne détourne pas les liens kyacode:// du vrai logiciel.
if (process.env.KYACODE_ESSAI) console.log("essai : liens kyacode:// non enregistrés");
else if (process.defaultApp) app.setAsDefaultProtocolClient("kyacode", process.execPath, [path.resolve(process.argv[1])]);
else app.setAsDefaultProtocolClient("kyacode");

function codeDe(argv) {
  const lien = argv.find((a) => a.startsWith("kyacode://"));
  if (!lien) return null;
  try {
    const u = new URL(lien);
    return u.host === "auth" ? u.searchParams.get("code") : null;
  } catch {
    return null;
  }
}
function recevoirCode(code) {
  if (!code) return;
  // Un code ne part qu'une fois : tout de suite si la page écoute, sinon quand elle dira « prêt ».
  if (fenetre && pagePrete) {
    montrer();
    fenetre.webContents.send("kyacode:connexion", code);
  } else codeEnAttente = code;
}
app.on("second-instance", (_e, argv) => {
  montrer();
  recevoirCode(codeDe(argv));
});
codeEnAttente = codeDe(process.argv);

// ---------- pages : un fichier de dist-embarque, sinon index.html pour une page du parcours ----------
const PAGES = new Set(JSON.parse(fs.readFileSync(path.join(DIST, "routes.json"), "utf8")));
const pageDuParcours = (chemin) => PAGES.has(chemin.replace(/\/$/, "") || "/");

function fichier(chemin) {
  const f = path.normalize(path.join(DIST, decodeURIComponent(chemin)));
  if (!f.startsWith(DIST)) return null; // pas de sortie du dossier
  try {
    return fs.statSync(f).isFile() ? f : null;
  } catch {
    return null;
  }
}

function servir(requete) {
  const { pathname } = new URL(requete.url);
  const f = fichier(pathname) || path.join(DIST, "index.html");
  return net.fetch(pathToFileURL(f).toString());
}

// ---------- fenêtre ----------
function creerFenetre() {
  fenetre = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 380,
    minHeight: 560,
    title: "KyaCode",
    icon: ICONE,
    backgroundColor: "#F4F7FB",
    autoHideMenuBar: true,
    // Barre de titre aux couleurs de KyaCode : la page dessine la barre (embarque/barre.ts), Windows garde
    // ses boutons, recolorés à chaque changement de thème (kyacode:barre).
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#E9EFF6", symbolColor: "#10233A", height: 34 },
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: [`--kyacode-serveur=${SERVEUR}`, `--kyacode-version=${app.getVersion()}`],
    },
  });
  fenetre.once("ready-to-show", () => fenetre.show());

  // Une page hors du parcours (espace classe, connexion…) ou un autre site : dans le vrai navigateur.
  const ouvrirDehors = (url) => {
    const u = new URL(url);
    if (chezNous(u)) return void shell.openExternal(SERVEUR + u.pathname + u.search + u.hash);
    if (u.protocol === "https:" || u.protocol === "http:") void shell.openExternal(u.href);
  };
  fenetre.webContents.on("will-navigate", (e, url) => {
    const u = new URL(url);
    if (chezNous(u) && (pageDuParcours(u.pathname) || fichier(u.pathname))) return;
    e.preventDefault();
    ouvrirDehors(url);
  });
  fenetre.webContents.setWindowOpenHandler(({ url }) => {
    ouvrirDehors(url);
    return { action: "deny" };
  });

  // Fermer la fenêtre : KyaCode reste dans la zone de notification (pour les rappels), sauf si on l'a coupé.
  fenetre.on("close", (e) => {
    if (quitter || !reglages().arrierePlan) return;
    e.preventDefault();
    fenetre.hide();
    if (!reglages().prevenu) {
      ecrireReglages({ prevenu: true });
      new Notification({ title: "KyaCode reste là", body: "Kya te rappellera de coder. Pour quitter : clic droit sur l’icône KyaCode, près de l’horloge.", icon: ICONE }).show();
    }
  });
  fenetre.webContents.on("did-start-navigation", (d) => {
    if (d.isMainFrame && !d.isSameDocument) pagePrete = false;
  });
  fenetre.on("closed", () => {
    fenetre = null;
    pagePrete = false;
  });
  void fenetre.loadURL(`${ORIGINE}/`);
}

function montrer() {
  if (!fenetre) return creerFenetre();
  if (fenetre.isMinimized()) fenetre.restore();
  fenetre.show();
  fenetre.focus();
}

// ---------- réglages du logiciel (userData/reglages.json) ----------
const FICHIER_REGLAGES = () => path.join(app.getPath("userData"), "reglages.json");
function reglages() {
  try {
    return { arrierePlan: true, prevenu: false, ...JSON.parse(fs.readFileSync(FICHIER_REGLAGES(), "utf8")) };
  } catch {
    return { arrierePlan: true, prevenu: false };
  }
}
function ecrireReglages(maj) {
  fs.writeFileSync(FICHIER_REGLAGES(), JSON.stringify({ ...reglages(), ...maj }));
}

function creerTray() {
  tray = new Tray(nativeImage.createFromPath(ICONE).resize({ width: 16, height: 16 }));
  tray.setToolTip("KyaCode");
  const menu = () =>
    Menu.buildFromTemplate([
      { label: "Ouvrir KyaCode", click: montrer },
      {
        label: "Rester ouvert en arrière-plan (pour les rappels)",
        type: "checkbox",
        checked: reglages().arrierePlan,
        click: (item) => ecrireReglages({ arrierePlan: item.checked }),
      },
      { type: "separator" },
      { label: "Quitter", click: () => ((quitter = true), app.quit()) },
    ]);
  tray.setContextMenu(menu());
  tray.on("right-click", () => tray.setContextMenu(menu()));
  tray.on("click", montrer);
}

// ---------- pont avec la page ----------
const FICHIER_JETON = () => path.join(app.getPath("userData"), "jeton.bin");
ipcMain.handle("kyacode:jeton:lire", () => {
  try {
    const brut = fs.readFileSync(FICHIER_JETON());
    return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(brut) : null;
  } catch {
    return null;
  }
});
ipcMain.handle("kyacode:jeton:ecrire", (_e, jeton) => {
  if (!jeton) return void fs.rmSync(FICHIER_JETON(), { force: true });
  if (typeof jeton !== "string" || jeton.length > 4000 || !safeStorage.isEncryptionAvailable()) return;
  fs.writeFileSync(FICHIER_JETON(), safeStorage.encryptString(jeton)); // chiffré avec le compte Windows
});
ipcMain.handle("kyacode:externe", (_e, url) => {
  const u = new URL(url);
  if (u.protocol === "https:" || (u.protocol === "http:" && u.hostname === "localhost")) return shell.openExternal(u.href);
});
ipcMain.handle("kyacode:rappels", (_e, rappels) => {
  for (const t of minuteries.values()) clearTimeout(t);
  minuteries.clear();
  if (!Array.isArray(rappels) || !Notification.isSupported()) return;
  for (const r of rappels.slice(0, 5)) {
    const dans = Number(r.dans);
    if (!(dans > 0) || dans > 2 ** 31 - 1) continue; // setTimeout : 24 jours au plus
    minuteries.set(r.id, setTimeout(() => {
      const n = new Notification({ title: String(r.titre).slice(0, 80), body: String(r.texte).slice(0, 200), icon: ICONE });
      n.on("click", montrer);
      n.show();
    }, dans));
  }
});
const COULEUR = /^#[0-9a-f]{6}$/i;
ipcMain.on("kyacode:barre", (_e, couleurs) => {
  const { fond, texte } = couleurs || {};
  if (fenetre && COULEUR.test(fond) && COULEUR.test(texte)) fenetre.setTitleBarOverlay({ color: fond, symbolColor: texte });
});
ipcMain.on("kyacode:pret", (e) => {
  pagePrete = true;
  if (codeEnAttente) e.sender.send("kyacode:connexion", codeEnAttente);
  codeEnAttente = null;
});

// ---------- démarrage ----------
app.whenReady().then(() => {
  app.setAppUserModelId("com.kyacode.app"); // nom et icône des notifications Windows
  Menu.setApplicationMenu(null);
  protocol.handle("app", servir);
  creerFenetre();
  creerTray();
  if (app.isPackaged) {
    try {
      require("electron-updater").autoUpdater.checkForUpdatesAndNotify().catch(() => undefined);
    } catch {
      /* pas de mise à jour possible : on continue */
    }
  }
});
app.on("before-quit", () => (quitter = true));
app.on("window-all-closed", () => {
  if (!reglages().arrierePlan) app.quit();
});
