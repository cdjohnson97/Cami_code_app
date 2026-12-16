// Allège des modèles Meshy (.glb, ou .fbx sans squelette, ~1 à 2 millions de triangles) pour Mixamo, qui refuse les gros
// fichiers. À lancer à la main :
//   node scripts/mixamo-prepare.mjs <dossier de sortie> <nom>=<modèle> [<nom>=<modèle> …]
// Écrit pour chacun <nom>.zip (OBJ de 90 000 triangles, les mains gardées fines + texture, à déposer sur Mixamo), <nom>.jpg (texture, reprise
// ensuite par scripts/mishka-assets.mjs) et <nom>-vues.png et <nom>-mains.png (original en haut, allégé en bas, pour comparer).
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { zipSync } from "fflate";
import { MeshoptSimplifier } from "meshoptimizer";
import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { chromium } from "@playwright/test";

const TRIANGLES = 90_000;
/** Longueur des mains gardées détaillées, depuis le bout des doigts : sinon Mixamo ne trouve pas tous les doigts. */
const MAIN = 0.2;
THREE.TextureLoader.prototype.load = () => new THREE.Texture();
const [sortie, ...modeles] = process.argv.slice(2);
if (!sortie || !modeles.length) throw new Error("Usage : node scripts/mixamo-prepare.mjs <sortie> <nom>=<modèle> …");
fs.mkdirSync(sortie, { recursive: true });
await MeshoptSimplifier.ready;

/** .glb : premier maillage + texture de couleur. v retourné (glTF part du haut, OBJ du bas). */
function lireGlb(b) {
  const n = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + n).toString("utf8"));
  const bin = b.subarray(28 + n);
  const lire = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView];
    const T = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
    const len = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    if (!T || (v.byteStride && v.byteStride !== (len / a.count) * T.BYTES_PER_ELEMENT)) throw new Error("format glTF non géré");
    const debut = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new T(Uint8Array.from(bin.subarray(debut, debut + len * T.BYTES_PER_ELEMENT)).buffer);
  };
  const p = j.meshes[0].primitives[0];
  const uv = lire(p.attributes.TEXCOORD_0);
  for (let i = 1; i < uv.length; i += 2) uv[i] = 1 - uv[i];
  const img = j.images[j.textures[j.materials[p.material].pbrMetallicRoughness.baseColorTexture.index].source];
  const v = j.bufferViews[img.bufferView];
  return { pos: lire(p.attributes.POSITION), nor: lire(p.attributes.NORMAL), uv, index: Uint32Array.from(lire(p.indices)), image: bin.subarray(v.byteOffset, v.byteOffset + v.byteLength) };
}

/** .fbx : premier maillage + la plus grosse image PNG en couleurs embarquée (la couleur est la première). */
function lireFbx(b) {
  let m;
  new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), "").traverse((o) => { if (o.isMesh) m ??= o; });
  const g = mergeVertices(m.geometry, 1e-6);
  const debut = b.indexOf(Buffer.from("\x89PNG\r\n\x1a\n", "latin1"));
  const fin = b.indexOf(Buffer.from("IEND", "latin1"), debut) + 8;
  return { pos: new Float32Array(g.attributes.position.array), nor: new Float32Array(g.attributes.normal.array), uv: new Float32Array(g.attributes.uv.array), index: Uint32Array.from(g.index.array), image: b.subarray(debut, fin) };
}

const boutDesDoigts = (pos) => { let x = 0; for (let i = 0; i < pos.length; i += 3) x = Math.max(x, Math.abs(pos[i])); return x; };

function alleger({ pos, nor, uv, index }) {
  const n = pos.length / 3, attrs = new Float32Array(n * 5), mains = new Uint8Array(n), bout = boutDesDoigts(pos);
  for (let i = 0; i < n; i++) {
    attrs.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]], i * 5);
    mains[i] = Math.abs(pos[i * 3]) > bout - MAIN ? 1 : 0;
  }
  const passe = (idx, fixes, cible) => MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attrs, 5, [0.3, 0.3, 0.3, 4, 4], fixes, cible * 3, 0.05, ["Prune"]);
  // d'abord tout le corps, puis le reste du corps seulement : les mains gardent la finesse de la première passe
  const [moyen] = passe(index, null, Math.min(index.length / 3, 350_000));
  const [idx, err] = passe(moyen, mains, TRIANGLES);
  return { index: idx, err };
}

/**
 * Mixamo attend des paumes vers le sol. Un modèle aux paumes tournées vers l'avant (pouces en haut) sort avec des mains
 * décalées d'un quart de tour : le poignet se tord dès que l'animation baisse les bras. On tourne donc la main comme un
 * vrai avant-bras, peu à peu du coude au poignet (|x| = `coude` → `poignet`), autour de l'axe du bras.
 */
function paumesVersLeSol({ pos, nor }, coude, poignet) {
  for (const cote of [1, -1]) {
    const centre = (x) => {
      const b = new THREE.Box3(), v = new THREE.Vector3();
      for (let i = 0; i < pos.length; i += 3) if (Math.abs(cote * pos[i] - x) < 0.01) b.expandByPoint(v.set(pos[i], pos[i + 1], pos[i + 2]));
      return b.getCenter(new THREE.Vector3());
    };
    const a = centre(coude), axe = centre(poignet).sub(a).normalize().multiplyScalar(cote); // toujours vers +x
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.length; i += 3) {
      const t = THREE.MathUtils.smoothstep(cote * pos[i], coude, poignet);
      if (!t) continue;
      const angle = (t * Math.PI) / 2;
      v.set(pos[i], pos[i + 1], pos[i + 2]).sub(a).applyAxisAngle(axe, angle).add(a).toArray(pos, i);
      v.set(nor[i], nor[i + 1], nor[i + 2]).applyAxisAngle(axe, angle).toArray(nor, i);
    }
  }
}
/** Modèles Meshy aux paumes vers l'avant : où sont le coude et le poignet (|x|). */
const PAUMES_AVANT = { prof: [0.48, 0.74] };

/** Les pixels de la texture couverts par les triangles dont les trois sommets passent `garder(x, y, z)`. */
function pixelsDe(N, { pos, uv, index }, garder) {
  const pris = new Set();
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]];
    if (!v.every((i) => garder(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]))) continue;
    const u = v.map((i) => uv[i * 2] * N), w = v.map((i) => (1 - uv[i * 2 + 1]) * N);
    for (let y = Math.max(0, Math.floor(Math.min(...w))); y <= Math.min(N - 1, Math.max(...w)); y++)
      for (let x = Math.max(0, Math.floor(Math.min(...u))); x <= Math.min(N - 1, Math.max(...u)); x++) pris.add(y * N + x);
  }
  return [...pris];
}

/** Défauts de Meshy corrigés dans la texture, par nom de modèle. */
const RETOUCHES = {
  // Une main peinte en noir : on lui donne la couleur de peau de l'autre. La droite suit le bord du poignet.
  "mishka-motifs": (px, N, m) => {
    const main = (x, y) => x < -0.3 && y < 0.2 && 0.048 * (x + 0.463) + 0.053 * (y - 0.125) < -0.0002;
    const lum = (i) => (px[i * 3] + px[i * 3 + 1] + px[i * 3 + 2]) / 3;
    const peau = pixelsDe(N, m, (x, y) => main(-x, y)).filter((i) => lum(i) > 50);
    const moyenne = [0, 1, 2].map((k) => peau.reduce((t, i) => t + px[i * 3 + k], 0) / peau.length);
    for (const i of pixelsDe(N, m, main)) {
      const f = Math.min(1.06, 0.92 + lum(i) / 600);
      for (let k = 0; k < 3; k++) px[i * 3 + k] = moyenne[k] * f;
    }
    // L'autre main a la paume et l'intérieur des doigts noirs : même couleur, après la montre (2,5 cm plus loin).
    for (const i of pixelsDe(N, m, (x, y) => x > 0.3 && y < 0.2 && 0.048 * (-x + 0.463) + 0.053 * (y - 0.125) < -0.002)) {
      if (lum(i) > 62) continue;
      for (let k = 0; k < 3; k++) px[i * 3 + k] = moyenne[k] * 0.94;
    }
  },
};

/** Retire les miettes : les morceaux détachés de moins de 3 cm (pour un personnage de ~1,9). */
function sansMiettes({ pos }, index) {
  const parent = new Map(), cle = (i) => [0, 1, 2].map((k) => pos[i * 3 + k].toFixed(5)).join();
  const racine = (c) => { while (parent.get(c) !== c) { parent.set(c, parent.get(parent.get(c))); c = parent.get(c); } return c; };
  const cles = Array.from(index, cle);
  for (const c of cles) parent.set(c, c);
  for (let t = 0; t < cles.length; t += 3) { parent.set(racine(cles[t]), racine(cles[t + 1])); parent.set(racine(cles[t + 1]), racine(cles[t + 2])); }
  const boites = new Map();
  index.forEach((i, n) => {
    const r = racine(cles[n]);
    if (!boites.has(r)) boites.set(r, new THREE.Box3());
    boites.get(r).expandByPoint(new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]));
  });
  const v = new THREE.Vector3();
  return index.filter((_, n) => boites.get(racine(cles[n - (n % 3)])).getSize(v).length() > 0.03);
}

/**
 * Meshy découpe la texture en centaines d'îlots sur fond noir : allégé, le modèle déborde un peu des îlots et ce noir
 * apparaît en traits. On remplit donc le fond avec la couleur de l'îlot le plus proche.
 */
async function remplirFond(image, m, retouche) {
  const { uv, index } = m;
  const N = 2048;
  const px = await sharp(image, { limitInputPixels: false }).resize(N, N).removeAlpha().raw().toBuffer();
  const plein = new Uint8Array(N * N);
  for (let t = 0; t < index.length; t += 3) {
    const [x0, y0, x1, y1, x2, y2] = [0, 1, 2].flatMap((k) => [uv[index[t + k] * 2] * N - 0.5, (1 - uv[index[t + k] * 2 + 1]) * N - 0.5]);
    const d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (!d) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(y0, y1, y2))); y <= Math.min(N - 1, Math.max(y0, y1, y2)); y++)
      for (let x = Math.max(0, Math.ceil(Math.min(x0, x1, x2))); x <= Math.min(N - 1, Math.max(x0, x1, x2)); x++) {
        const a = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / d, b = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / d;
        if (a >= 0 && b >= 0 && a + b <= 1) plein[y * N + x] = 1;
      }
  }
  retouche?.(px, N, m);
  // Le bord d'un îlot est déjà mêlé de noir : on le refait (2 pixels), sauf pour les îlots trop fins (montures de
  // lunettes), qui disparaîtraient en entier.
  const voisins = (src, i) => src[i - 1] + src[i + 1] + src[i - N] + src[i + N];
  const tout = plein.slice();
  for (let passe = 0; passe < 2; passe++) {
    const avant = plein.slice();
    for (let i = N; i < N * N - N; i++) if (avant[i] && voisins(avant, i) < 4) plein[i] = 0;
  }
  const proche = plein.slice();
  for (let passe = 0; passe < 4; passe++) {
    const avant = proche.slice();
    for (let i = N; i < N * N - N; i++) if (tout[i] && !avant[i] && voisins(avant, i)) proche[i] = 1;
  }
  for (let i = 0; i < N * N; i++) if (tout[i] && !proche[i]) plein[i] = 1;
  const file = new Int32Array(N * N);
  let fin = 0;
  for (let i = 0; i < N * N; i++) if (plein[i]) file[fin++] = i;
  for (let q = 0; q < fin; q++) {
    const i = file[q], x = i % N;
    for (const j of [x ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) {
      if (j < 0 || j >= N * N || plein[j]) continue;
      plein[j] = 1;
      px.copy(px, j * 3, i * 3, i * 3 + 3);
      file[fin++] = j;
    }
  }
  return sharp(px, { raw: { width: N, height: N, channels: 3 } }).jpeg({ quality: 90 }).toBuffer();
}

/** Garde les seuls sommets utilisés et écrit l'OBJ. */
function obj(nom, { pos, nor, uv }, index) {
  const vu = new Map(), l = [`mtllib ${nom}.mtl`, `o ${nom}`], vt = [], vn = [], f = [];
  for (const i of index) if (!vu.has(i)) {
    vu.set(i, vu.size + 1);
    l.push(`v ${[0, 1, 2].map((k) => pos[i * 3 + k].toFixed(6)).join(" ")}`);
    vt.push(`vt ${uv[i * 2].toFixed(6)} ${uv[i * 2 + 1].toFixed(6)}`);
    vn.push(`vn ${[0, 1, 2].map((k) => nor[i * 3 + k].toFixed(4)).join(" ")}`);
  }
  for (let i = 0; i < index.length; i += 3) f.push("f " + [0, 1, 2].map((k) => { const n = vu.get(index[i + k]); return `${n}/${n}/${n}`; }).join(" "));
  return [...l, ...vt, ...vn, `usemtl ${nom}`, ...f, ""].join("\n");
}

const ROOT = process.cwd();
const fichiers = new Map();
const nav = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await nav.newPage({ viewport: { width: 1600, height: 560 } });
await page.route("http://vues.local/**", (r) => {
  const u = new URL(r.request().url()).pathname;
  if (u === "/") return r.fulfill({ contentType: "text/html", body: `<script type="importmap">{"imports":{"three":"/nm/three/build/three.module.js"}}</script><body style="margin:0"></body>` });
  if (u.startsWith("/nm/")) return r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(path.join(ROOT, "node_modules", u.slice(4))) });
  return r.fulfill({ contentType: "application/octet-stream", body: fichiers.get(u) });
});
await page.goto("http://vues.local/");
async function vues(m, index, jpg, mains = false) {
  for (const [k, v] of Object.entries({ pos: m.pos, nor: m.nor, uv: m.uv, idx: index })) fichiers.set("/" + k, Buffer.from(v.buffer, v.byteOffset, v.byteLength));
  fichiers.set("/jpg", jpg);
  await page.evaluate(async (mains) => {
    const T = await import("three");
    const buf = async (n) => (await fetch("/" + n, { cache: "no-store" })).arrayBuffer();
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(new Float32Array(await buf("pos")), 3));
    g.setAttribute("normal", new T.BufferAttribute(new Float32Array(await buf("nor")), 3));
    g.setAttribute("uv", new T.BufferAttribute(new Float32Array(await buf("uv")), 2));
    g.setIndex(new T.BufferAttribute(new Uint32Array(await buf("idx")), 1));
    const map = new T.Texture(await createImageBitmap(new Blob([await buf("jpg")]), { imageOrientation: "flipY" }));
    map.flipY = false; map.colorSpace = T.SRGBColorSpace; map.needsUpdate = true;
    window.rendu?.dispose(); document.body.innerHTML = "";
    const r = (window.rendu = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }));
    r.setSize(1600, 560); r.autoClear = false; r.setClearColor("#eef3f8"); r.clear(); document.body.append(r.domElement);
    const s = new T.Scene(), o = new T.Mesh(g, new T.MeshStandardMaterial({ map, roughness: 0.85, side: T.DoubleSide }));
    const l = new T.DirectionalLight(0xffffff, 1.6); l.position.set(1, 2, 3);
    s.add(o, l, new T.HemisphereLight(0xffffff, 0x8899aa, 2.2));
    const voir = (x, angle, y, h) => { const c = new T.OrthographicCamera(-h * 400 / 560 / 2 * 1, h * 400 / 560 / 2, h / 2, -h / 2, 0.1, 10); c.position.set(0, y, 5); o.rotation.y = angle; r.setViewport(x, 0, 400, 560); r.render(s, c); };
    if (mains) {
      const p = g.attributes.position, v = new T.Vector3(), use = new Set(g.index.array);
      const centre = (c) => { let x = 0; const b = new T.Box3(); for (const i of use) x = Math.max(x, c * p.getX(i)); for (const i of use) if (c * p.getX(i) > x - 0.2) b.expandByPoint(v.fromBufferAttribute(p, i)); return b.getCenter(new T.Vector3()); };
      const g1 = centre(1), d1 = centre(-1);
      const pres = (k, at, dir, h) => { const c = new T.OrthographicCamera(-h * 400 / 560 / 2, h * 400 / 560 / 2, h / 2, -h / 2, 0.01, 10); c.position.copy(at).addScaledVector(new T.Vector3(...dir), 2); c.lookAt(at); r.setViewport(k * 400, 0, 400, 560); r.render(s, c); };
      pres(0, g1, [0, 0, 1], 0.36); pres(1, g1, [0.3, 1, 0.2], 0.36); pres(2, d1, [0, 0, 1], 0.36); pres(3, g1.clone().setX(g1.x * 0.75), [0, 0.5, 1], 0.9);
      return;
    }
    voir(0, 0, 0, 2.7); voir(400, 0, 0.72, 0.6); voir(800, Math.PI / 2, 0, 2); voir(1200, Math.PI, 0, 2.7);
  }, mains);
  return page.screenshot();
}

for (const arg of modeles) {
  const [nom, fichier] = [arg.slice(0, arg.indexOf("=")), arg.slice(arg.indexOf("=") + 1)];
  const b = fs.readFileSync(fichier);
  const m = b.toString("latin1", 0, 4) === "glTF" ? lireGlb(b) : lireFbx(b);
  const jpg = await remplirFond(m.image, m, RETOUCHES[nom]);
  const avant = [await vues(m, m.index, jpg), await vues(m, m.index, jpg, true)];
  if (PAUMES_AVANT[nom]) paumesVersLeSol(m, ...PAUMES_AVANT[nom]);
  const { index: brut, err } = alleger(m);
  const index = sansMiettes(m, brut);
  const mtl = `newmtl ${nom}\nKa 1 1 1\nKd 1 1 1\nKs 0 0 0\nd 1\nillum 1\nmap_Kd ${nom}.jpg\n`;
  const zip = zipSync({ [`${nom}.obj`]: Buffer.from(obj(nom, m, index)), [`${nom}.mtl`]: Buffer.from(mtl), [`${nom}.jpg`]: jpg });
  fs.writeFileSync(path.join(sortie, `${nom}.zip`), zip);
  fs.writeFileSync(path.join(sortie, `${nom}.jpg`), jpg);
  const apres = [await vues(m, index, jpg), await vues(m, index, jpg, true)];
  for (const [k, suffixe] of ["vues", "mains"].entries())
    await sharp({ create: { width: 1600, height: 1120, channels: 3, background: "#fff" } }).composite([{ input: avant[k], left: 0, top: 0 }, { input: apres[k], left: 0, top: 560 }]).png().toFile(path.join(sortie, `${nom}-${suffixe}.png`));
  console.log(`${nom} : ${m.index.length / 3} → ${index.length / 3} triangles (écart ${(err * 100).toFixed(2)} %), zip ${(zip.length / 1048576).toFixed(1)} Mo`);
}
await nav.close();
