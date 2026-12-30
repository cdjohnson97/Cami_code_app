// KyaCode pour Windows (Electron). Le parcours est embarqué (dist-embarque/, construit par Vite à partir du même
// src/ que le site) et servi sous app://kyacode ; les comptes et les classes restent sur le serveur (Render),
// joints avec un jeton d'appareil de 90 jours. Voir docs/superpowers/specs/2026-12-12-applis-bureau-mobile-design.md.
const { app, BrowserWindow, Menu, Notification, Tray, WebContentsView, dialog, ipcMain, nativeImage, net, powerMonitor, protocol, safeStorage, session, shell } = require("electron");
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
let espace = null; // l'espace classe, prof ou admin affiché par-dessus le parcours
let sombre = false;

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
  // Les photos de profil (des <img>, sans jeton) : demandées au serveur à la place de la page.
  const { pathname, search } = new URL(requete.url);
  if (pathname.startsWith("/api/avatars/")) return net.fetch(SERVEUR + pathname + search, { headers: { Authorization: `Bearer ${lireJeton()}` } });
  const f = fichier(pathname) || path.join(DIST, "index.html");
  return net.fetch(pathToFileURL(f).toString());
}

// ---------- fenêtre ----------
function creerFenetre(chemin = "/") {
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

  fenetre.webContents.on("will-navigate", (e, url) => {
    const u = new URL(url);
    if (chezNous(u) && (pageDuParcours(u.pathname) || fichier(u.pathname))) return;
    e.preventDefault();
    ouvrir(url);
  });
  fenetre.webContents.setWindowOpenHandler(({ url }) => {
    ouvrir(url);
    return { action: "deny" };
  });
  fenetre.on("resize", placerEspace);

  // Fermer la fenêtre : KyaCode reste dans la zone de notification (pour les rappels), sauf si on l'a coupé.
  fenetre.on("close", (e) => {
    if (quitter || !reglages().arrierePlan) return;
    e.preventDefault();
    fenetre.hide();
    if (!reglages().prevenu) {
      ecrireReglages({ prevenu: true });
      new Notification({ title: "KyaCode reste là", body: "Tu recevras tes notifications. Pour quitter : clic droit sur l’icône KyaCode, près de l’horloge.", icon: ICONE }).show();
    }
  });
  fenetre.webContents.on("did-start-navigation", (d) => {
    if (d.isMainFrame && !d.isSameDocument) pagePrete = false;
  });
  fenetre.on("closed", () => {
    fenetre = null;
    espace = null;
    pagePrete = false;
  });
  void fenetre.loadURL(ORIGINE + chemin);
}

function montrer() {
  if (!fenetre) return creerFenetre();
  if (fenetre.isMinimized()) fenetre.restore();
  fenetre.show();
  fenetre.focus();
}

// ---------- où s'ouvre une adresse ----------
// Le parcours : la page embarquée. Les espaces (classe, prof, admin) : le site, dans cette fenêtre. Le reste (connexion,
// autre site) : le vrai navigateur.
const ESPACES = /^\/(eleve|enseignant|admin|rejoindre|accueil)(\/|$)/;

function ouvrir(adresse) {
  const u = new URL(adresse);
  const chemin = u.pathname + u.search + u.hash;
  if (chezNous(u) || u.origin === SERVEUR) {
    if (ESPACES.test(u.pathname)) return ouvrirEspace(chemin);
    if (pageDuParcours(u.pathname)) return ouvrirParcours(chemin);
    return void shell.openExternal(SERVEUR + chemin);
  }
  if (u.protocol === "https:" || u.protocol === "http:") void shell.openExternal(u.href);
}

function ouvrirParcours(chemin) {
  fermerEspace();
  if (!fenetre) return creerFenetre(chemin);
  // Le parcours suit `history` (embarque/shims/navigation.ts) : pas de rechargement, rien n'est perdu.
  if (pagePrete) void fenetre.webContents.executeJavaScript(`location.pathname + location.search + location.hash === ${JSON.stringify(chemin)} || history.pushState(null, "", ${JSON.stringify(chemin)}), 0`);
  else void fenetre.loadURL(ORIGINE + chemin);
}

// ---------- espace classe, prof ou admin : le site, sous notre barre de titre ----------
// Sa session est à part de celle du parcours. Le jeton du logiciel est ajouté ici aux seules requêtes vers notre serveur :
// la page ne le voit jamais.
const BARRE = 34;
let sessionPrete = null;
function sessionEspace() {
  if (sessionPrete) return sessionPrete;
  const s = session.fromPartition("persist:espace");
  s.webRequest.onBeforeSendHeaders((d, suite) => {
    const jeton = new URL(d.url).origin === SERVEUR ? lireJeton() : null;
    suite({ requestHeaders: jeton ? { ...d.requestHeaders, Authorization: `Bearer ${jeton}` } : d.requestHeaders });
  });
  s.setPermissionRequestHandler((_w, droit, suite) => suite(droit === "clipboard-sanitized-write" || droit === "fullscreen"));
  return (sessionPrete = s);
}

function placerEspace() {
  if (!fenetre || !espace) return;
  const { width, height } = fenetre.getContentBounds();
  espace.setBounds({ x: 0, y: BARRE, width, height: Math.max(0, height - BARRE) });
}

function fermerEspace() {
  if (!espace) return;
  const vue = espace;
  espace = null;
  if (fenetre) {
    fenetre.contentView.removeChildView(vue);
    fenetre.webContents.focus();
  }
  vue.webContents.close();
}

const seConnecter = () => void shell.openExternal(`${SERVEUR}/app-connexion?retour=${encodeURIComponent("kyacode://auth")}`);

/** Une page demandée depuis l'espace en sort-elle ? Si oui, on l'ouvre au bon endroit. */
function sortDeLEspace(adresse) {
  const u = new URL(adresse);
  if (!["http:", "https:"].includes(u.protocol)) return false;
  if (u.origin === SERVEUR) {
    if (ESPACES.test(u.pathname) || u.pathname.startsWith("/api/")) return false;
    if (u.pathname === "/au-revoir") {
      // « Se déconnecter » : le parcours enregistre, vide l'appareil et oublie le jeton (lib/signOut.ts).
      fermerEspace();
      fenetre?.webContents.send("kyacode:espace", { type: "deconnexion" });
      return true;
    }
    if (u.pathname === "/login") {
      fermerEspace();
      seConnecter();
      return true;
    }
  }
  ouvrir(u.href);
  return true;
}

const attente = () =>
  `data:text/html;charset=utf-8,${encodeURIComponent(`<body style="margin:0;height:100vh;display:grid;place-items:center;font:600 15px system-ui;background:${sombre ? "#0F1622" : "#F4F7FB"};color:${sombre ? "#A9B8CB" : "#4A5B70"}">Ouverture de ton espace…`)}`;

// Pas encore connecté·e : la connexion se fait dans le navigateur, puis l'espace demandé s'ouvre ici (kyacode:jeton:ecrire).
let espaceDemande = null;
function ouvrirEspace(chemin) {
  if (!lireJeton()) {
    espaceDemande = { chemin, quand: Date.now() };
    return seConnecter();
  }
  if (!fenetre) creerFenetre();
  const adresse = SERVEUR + chemin;
  if (espace) return void espace.webContents.loadURL(adresse).catch(() => undefined);
  const vue = new WebContentsView({
    webPreferences: { preload: path.join(__dirname, "espace-preload.cjs"), session: sessionEspace(), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  espace = vue;
  vue.setBackgroundColor(sombre ? "#0F1622" : "#F4F7FB");
  const w = vue.webContents;
  const garder = (e, url) => sortDeLEspace(url) && e.preventDefault();
  w.on("will-navigate", garder);
  w.on("will-redirect", garder);
  w.on("did-navigate-in-page", (_e, url, principal) => principal && sortDeLEspace(url));
  w.setWindowOpenHandler(({ url }) => {
    ouvrir(url);
    return { action: "deny" };
  });
  w.on("did-fail-load", (_e, code, _texte, _url, principal) => {
    if (!principal || code === -3 || espace !== vue) return; // -3 : navigation remplacée par une autre
    fermerEspace();
    void dialog.showMessageBox(fenetre, { type: "info", title: "KyaCode", message: "Ton espace ne s’ouvre pas", detail: "Il a besoin d’internet. Vérifie ta connexion, puis réessaie. Le parcours, lui, marche sans internet." });
  });
  w.once("did-navigate", () => w.navigationHistory.clear());
  fenetre.contentView.addChildView(vue);
  placerEspace();
  void w.loadURL(attente()).then(() => {
    if (espace !== vue) return;
    w.once("did-navigate", () => w.navigationHistory.clear());
    w.focus();
    return w.loadURL(adresse);
  }).catch(() => undefined);
}
ipcMain.on("kyacode:espace:sort", (e, url) => {
  // Répondre avant d'agir : fermer l'espace détruit la page qui attend la réponse.
  const u = new URL(url);
  const sort = u.origin === SERVEUR && !ESPACES.test(u.pathname) && !u.pathname.startsWith("/api/");
  e.returnValue = sort; // s'écrit, ne se relit pas
  if (sort) setImmediate(() => sortDeLEspace(url));
});
ipcMain.on("kyacode:espace:theme", (e, theme) => {
  if (theme === undefined) e.returnValue = sombre ? "dark" : "light";
  else if (theme === "dark" || theme === "light") fenetre?.webContents.send("kyacode:espace", { type: "theme", theme });
});

// ---------- notifications ----------
// Deux sortes : les rappels de Kya (calculés par le parcours, lib/rappels.ts) et les nouveautés du compte (devoirs, messages,
// commentaires…), demandées au serveur toutes les minutes. Tout se passe ici, pas dans la page : ça marche fenêtre fermée,
// après une mise en veille, et quand le logiciel démarre caché avec Windows.
const affichees = new Set(); // gardées en vie, sinon le clic ne répond plus
function notifier(titre, texte, adresse) {
  const n = new Notification({ title: String(titre).slice(0, 120), body: String(texte).slice(0, 240), icon: ICONE });
  affichees.add(n);
  const oublier = () => affichees.delete(n);
  n.on("click", () => {
    oublier();
    montrer();
    if (adresse) ouvrir(adresse);
  });
  n.on("failed", oublier);
  n.show();
  if (affichees.size > 30) affichees.delete(affichees.values().next().value);
}

function donnerRappels() {
  const rappels = reglages().rappels || [];
  const maintenant = Date.now();
  const dus = rappels.filter((r) => r.quand <= maintenant);
  if (!dus.length) return;
  ecrireReglages({ rappels: rappels.filter((r) => r.quand > maintenant) });
  // PC éteint trop longtemps : un vieux rappel n'a plus de sens. Un seul à la fois.
  const r = dus.filter((x) => maintenant - x.quand < 12 * 3_600_000).at(-1);
  if (r) notifier(r.titre, r.texte, r.url ? new URL(r.url, `${ORIGINE}/`).href : null);
}

let releve = false;
async function releverNotifs() {
  const jeton = lireJeton();
  if (!jeton || releve) return;
  releve = true;
  try {
    const { depuis } = reglages();
    const r = await net.fetch(`${SERVEUR}/api/app/notifications${depuis ? `?depuis=${depuis}` : ""}`, { headers: { Authorization: `Bearer ${jeton}` }, signal: AbortSignal.timeout(30_000) });
    if (!r.ok || lireJeton() !== jeton) return; // jeton périmé, ou compte changé entre-temps
    const d = await r.json();
    if (d.depuis !== depuis) ecrireReglages({ depuis: d.depuis });
    // Une plus récente de même sujet remplace l'ancienne ; rien pour la page que l'on a sous les yeux.
    const ici = fenetre?.isFocused() && espace ? new URL(espace.webContents.getURL()).pathname : null;
    const notifs = [...new Map(d.notifs.map((n) => [n.tag, n])).values()].filter((n) => new URL(n.url, SERVEUR).pathname !== ici);
    if (notifs.length > 3) notifier(`${notifs.length} nouveautés sur KyaCode`, notifs.map((n) => n.title).join(" · "), new URL(notifs.at(-1).url, SERVEUR).href);
    else for (const n of notifs) notifier(n.title, n.body, new URL(n.url, SERVEUR).href);
  } catch {
    /* hors-ligne : au prochain passage */
  } finally {
    releve = false;
  }
}
function passage() {
  if (!Notification.isSupported()) return;
  donnerRappels();
  void releverNotifs();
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
        label: "Rester ouvert en arrière-plan (pour les notifications)",
        type: "checkbox",
        checked: reglages().arrierePlan,
        click: (item) => ecrireReglages({ arrierePlan: item.checked }),
      },
      {
        label: "Démarrer avec Windows",
        type: "checkbox",
        checked: app.getLoginItemSettings({ args: ["--cache"] }).openAtLogin,
        click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked, args: ["--cache"] }),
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
let jetonLu; // undefined : pas encore lu
function lireJeton() {
  if (jetonLu !== undefined) return jetonLu;
  try {
    jetonLu = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(fs.readFileSync(FICHIER_JETON())) : null;
  } catch {
    jetonLu = null;
  }
  return jetonLu;
}
ipcMain.handle("kyacode:jeton:lire", lireJeton);
ipcMain.handle("kyacode:jeton:ecrire", async (_e, jeton) => {
  if (jeton && (typeof jeton !== "string" || jeton.length > 4000 || !safeStorage.isEncryptionAvailable())) return;
  if (jeton) fs.writeFileSync(FICHIER_JETON(), safeStorage.encryptString(jeton)); // chiffré avec le compte Windows
  else fs.rmSync(FICHIER_JETON(), { force: true });
  jetonLu = jeton || null;
  // Autre compte, ou plus de compte : rien de l'ancien ne reste (PC partagé).
  fermerEspace();
  ecrireReglages({ depuis: undefined });
  await sessionEspace().clearStorageData();
  if (!jeton) return;
  void releverNotifs();
  const demande = espaceDemande;
  espaceDemande = null;
  if (demande && Date.now() - demande.quand < 10 * 60_000) ouvrirEspace(demande.chemin);
});
ipcMain.handle("kyacode:externe", (_e, url) => {
  const u = new URL(url);
  if (u.protocol === "https:" || (u.protocol === "http:" && u.hostname === "localhost")) return ouvrir(u.href);
});
ipcMain.handle("kyacode:rappels", (_e, rappels) => {
  if (!Array.isArray(rappels)) return;
  const maintenant = Date.now();
  ecrireReglages({ rappels: rappels.slice(0, 5).filter((r) => Number(r.dans) > 0).map((r) => ({ quand: maintenant + Number(r.dans), titre: String(r.titre).slice(0, 80), texte: String(r.texte).slice(0, 240), url: typeof r.url === "string" && r.url.startsWith("/") ? r.url.slice(0, 200) : null })) });
});
const COULEUR = /^#[0-9a-f]{6}$/i;
ipcMain.on("kyacode:barre", (_e, couleurs) => {
  const { fond, texte } = couleurs || {};
  if (!fenetre || !COULEUR.test(fond) || !COULEUR.test(texte)) return;
  fenetre.setTitleBarOverlay({ color: fond, symbolColor: texte });
  sombre = parseInt(fond.slice(3, 5), 16) < 128; // la composante verte suffit à dire clair ou sombre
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
  // « Démarrer avec Windows » : seulement l'icône. Ouvrir la page compterait comme une visite (série, rappels).
  if (!process.argv.includes("--cache") || codeEnAttente) creerFenetre();
  creerTray();
  passage();
  setInterval(passage, 60_000);
  powerMonitor.on("resume", () => setTimeout(passage, 5_000)); // le temps que le réseau revienne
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
