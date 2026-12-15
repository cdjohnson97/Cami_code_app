// Fabrique l'installeur Windows (electron-builder), avec un correctif.
//
// Bug d'electron-builder 26.18 sous Windows : pour créer le désinstalleur, il lance
// l'installeur avec `env: { __COMPAT_LAYER: "RunAsInvoker" }` SEUL (sans le reste de
// l'environnement). TEMP et TMP disparaissent, et l'installeur s'arrête sur
// « Error writing temporary file. Make sure your temp folder is valid ».
// On complète donc l'environnement par celui du processus. À retirer quand
// electron-builder le fera lui-même (vm/WineVm.js, branche win32).
const util = require("builder-util");

const execOriginal = util.exec;
util.exec = (file, args, options, ...rest) => {
  if (process.platform === "win32" && options && options.env) {
    options = { ...options, env: { ...process.env, ...options.env } };
  }
  return execOriginal(file, args, options, ...rest);
};

// Le dossier du projet peut porter l'étiquette Windows « intégrité faible » (posée par
// un bac à sable, ici `default-workspace`), héritée par tout ce qu'il contient : un .exe
// fabriqué dedans démarre en intégrité faible et ne peut plus écrire dans %TEMP% (même
// erreur). On fabrique donc l'installeur hors du projet, dans ~/KyaCode-installeur
// (ou KYACODE_SORTIE).
const os = require("os");
const path = require("path");
const config = require("../electron-builder.config.cjs");
const sortie = process.env.KYACODE_SORTIE || path.join(os.homedir(), "KyaCode-installeur");

const { build, Platform } = require("electron-builder");

build({
  targets: Platform.WINDOWS.createTarget(),
  config: {
    ...config,
    directories: { ...config.directories, output: sortie },
  },
  publish: "never",
})
  .then(() => console.log(`\nInstalleur prêt dans ${sortie}`)).catch((erreur) => {
  console.error(erreur);
  process.exit(1);
});
