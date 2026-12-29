// Fabrique l'APK Android de KyaCode (après `npm run android:sync`), puis le copie dans ~/KyaCode-installeur/KyaCode.apk.
// Gradle a besoin d'un JDK 21 : on prend celui d'Android Studio s'il existe (JAVA_HOME peut viser une version trop
// récente, que le plugin Android refuse).
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const racine = path.resolve(__dirname, "..");
const jbr = "C:\\Program Files\\Android\\Android Studio\\jbr";
const env = { ...process.env };
if (fs.existsSync(path.join(jbr, "bin", "java.exe"))) env.JAVA_HOME = jbr;

const windows = process.platform === "win32";
const gradlew = path.join(racine, "android", windows ? "gradlew.bat" : "gradlew");
const r = spawnSync(windows ? `"${gradlew}"` : gradlew, ["assembleRelease"], {
  cwd: path.join(racine, "android"),
  env,
  stdio: "inherit",
  shell: windows,
});
if (r.status !== 0) process.exit(r.status || 1);

// Version « release », signée avec la clé de KyaCode (voir android/app/build.gradle) : un APK de débogage est refusé
// par certains téléphones (Play Protect, surcouches Xiaomi, Tecno, Samsung…).
const apk = path.join(racine, "android", "app", "build", "outputs", "apk", "release", "app-release.apk");
if (!fs.existsSync(apk)) {
  console.error("APK non signé : il manque la clé (~/KyaCode-cle-android/cle.properties).");
  process.exit(1);
}
const sortie = process.env.KYACODE_SORTIE || path.join(os.homedir(), "KyaCode-installeur");
fs.mkdirSync(sortie, { recursive: true });
fs.copyFileSync(apk, path.join(sortie, "KyaCode.apk"));
// Celui que le site propose dans Réglages → Application (numéro et taille affichés : src/lib/androidApk.ts).
fs.copyFileSync(apk, path.join(racine, "public", "telechargements", "kyacode.apk"));
console.log(`\nAPK prêt : ${path.join(sortie, "KyaCode.apk")}`);
