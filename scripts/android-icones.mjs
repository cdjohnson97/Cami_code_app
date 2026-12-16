// Icônes et écran de démarrage de l'appli Android, à partir des icônes du site (public/icons) : la tête de Kya.
// À relancer si l'icône change : node scripts/android-icones.mjs
import sharp from "sharp";
import { readdirSync, writeFileSync } from "node:fs";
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
console.log("Icônes et écran de démarrage Android à jour.");
