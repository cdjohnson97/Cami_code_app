// Icônes et écran de démarrage de l'appli Android, à partir des icônes du site (public/icons) : la tête de Kya.
// À relancer si l'icône change : node scripts/android-icones.mjs
import sharp from "sharp";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const res = "android/app/src/main/res";
const FOND = "#EAF3FB"; // couleur de la tuile de icon-maskable-512.png
const tailles = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };

for (const [d, t] of Object.entries(tailles)) {
  const dossier = join(res, `mipmap-${d}`);
  await sharp("public/icons/icon-512.png").resize(t, t).toFile(join(dossier, "ic_launcher.png"));
  await sharp("public/icons/icon-512.png").resize(t, t).composite([{ input: Buffer.from(`<svg width="${t}" height="${t}"><circle cx="${t / 2}" cy="${t / 2}" r="${t / 2}"/></svg>`), blend: "dest-in" }]).toFile(join(dossier, "ic_launcher_round.png"));
  // Icône adaptative : 108 dp, la tête dans la zone sûre (66 dp au centre).
  const f = Math.round((t * 108) / 48);
  await sharp("public/icons/icon-maskable-512.png").resize(f, f).toFile(join(dossier, "ic_launcher_foreground.png"));
}
writeFileSync(join(res, "values", "ic_launcher_background.xml"), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${FOND}</color>\n</resources>\n`);

// Écran de démarrage : la tête de Kya au centre, sur le fond clair de l'appli.
for (const d of readdirSync(res).filter((n) => n.startsWith("drawable"))) {
  const fichier = join(res, d, "splash.png");
  let meta;
  try { meta = await sharp(fichier).metadata(); } catch { continue; }
  const cote = Math.round(Math.min(meta.width, meta.height) * 0.32);
  const kya = await sharp("public/icons/icon-512.png").resize(cote, cote).toBuffer();
  const image = await sharp({ create: { width: meta.width, height: meta.height, channels: 4, background: "#F4F7FB" } }).composite([{ input: kya, gravity: "center" }]).png().toBuffer();
  writeFileSync(fichier, image);
}
// Petite icône de la barre d'état (notifications) : Android n'en garde que la transparence, donc une silhouette blanche,
// visière en creux. La même sert au site (`badge` dans src/app/sw.js/route.ts).
const silhouette = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="100 50 312 312">
  <mask id="m"><rect x="100" y="50" width="312" height="312" fill="#fff"/><rect x="166" y="172" width="180" height="122" rx="48" fill="#000"/></mask>
  <g fill="#fff">
    <rect x="246" y="96" width="20" height="50"/><circle cx="256" cy="84" r="25"/>
    <rect x="106" y="194" width="34" height="82" rx="14"/><rect x="372" y="194" width="34" height="82" rx="14"/>
    <rect x="132" y="136" width="248" height="196" rx="66" mask="url(#m)"/>
    <circle cx="216" cy="232" r="25"/><circle cx="296" cy="232" r="25"/>
  </g></svg>`);
for (const [d, t] of Object.entries({ mdpi: 24, hdpi: 36, xhdpi: 48, xxhdpi: 72, xxxhdpi: 96 })) {
  mkdirSync(join(res, `drawable-${d}`), { recursive: true });
  await sharp(silhouette, { density: 300 }).resize(t, t).png().toFile(join(res, `drawable-${d}`, "ic_stat_kya.png"));
}
await sharp(silhouette, { density: 300 }).resize(96, 96).png().toFile("public/icons/badge-96.png");
console.log("Icônes et écran de démarrage Android à jour.");
