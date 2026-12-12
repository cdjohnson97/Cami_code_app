// Converts Mishka's Mixamo files into what the app loads (public/mishka/). Run by hand:
//   node scripts/mishka-assets.mjs <character dir> <animations dir> [views dir]
// <character dir>: mishka-<outfit>.fbx (Mixamo, With Skin) + mishka-<outfit>.jpg (base colour).
// <animations dir>: the Mixamo clips, Without Skin, 30 fps (names below).
// Writes public/mishka/<outfit>.glb (mesh + skeleton + JPEG texture ≤ 1024 px), anims.glb (the
// clips, shared), mishka.webp (still picture) and, if [views dir] is given, 4 views per outfit.
// No Draco and no new dependency: three's loaders/exporter in Node, sharp, Playwright's Chromium.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "mishka");
const mod = (p) => import(pathToFileURL(path.join(ROOT, "node_modules", p)).href);

const [charDir, animDir, viewsDir] = process.argv.slice(2);
if (!charDir || !animDir) {
  console.error("Usage: node scripts/mishka-assets.mjs <character dir> <animations dir> [views dir]");
  process.exit(1);
}

// FileReader is all GLTFExporter needs from the browser when no texture goes through it.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((b) => { this.result = b; this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then((b) => { this.result = "data:application/octet-stream;base64," + Buffer.from(b).toString("base64"); this.onloadend?.(); }); }
};

const THREE = await mod("three/build/three.module.js");
THREE.TextureLoader.prototype.load = () => new THREE.Texture(); // textures come from the .jpg
const { FBXLoader } = await mod("three/examples/jsm/loaders/FBXLoader.js");
const { GLTFExporter } = await mod("three/examples/jsm/exporters/GLTFExporter.js");
const { mergeVertices } = await mod("three/examples/jsm/utils/BufferGeometryUtils.js");
const sharp = (await mod("sharp/dist/index.mjs")).default;

const CLIPS = {
  idle: "Breathing Idle", wave: "Waving", clap: "Clapping", talk: "Talking",
  walk: "Walking", cheer: "Victory Idle", look: "Look Around",
};

function loadFbx(file) {
  const b = fs.readFileSync(file);
  return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "");
}
const exportGlb = (obj, animations = []) =>
  new Promise((res, rej) => new GLTFExporter().parse(obj, (r) => res(Buffer.from(r)), rej, { binary: true, animations }));

/** Adds a JPEG as the base colour texture of material 0, inside an existing .glb. */
function withJpeg(glb, jpeg) {
  const jsonLen = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString("utf8").trim());
  let bin = glb.subarray(20 + jsonLen + 8);
  const pad = (n) => (4 - (n % 4)) % 4;
  const offset = bin.length;
  bin = Buffer.concat([bin, jpeg, Buffer.alloc(pad(jpeg.length))]);
  json.buffers[0].byteLength = bin.length;
  json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: jpeg.length });
  json.images = [{ bufferView: json.bufferViews.length - 1, mimeType: "image/jpeg" }];
  json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }];
  json.textures = [{ sampler: 0, source: 0 }];
  json.materials[0].pbrMetallicRoughness.baseColorTexture = { index: 0 };
  let js = Buffer.from(JSON.stringify(json));
  js = Buffer.concat([js, Buffer.alloc(pad(js.length), 0x20)]);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const c = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
  return Buffer.concat([head, c(js.length, 0x4e4f534a), js, c(bin.length, 0x004e4942), bin]);
}

fs.mkdirSync(OUT, { recursive: true });
const kb = (n) => `${(n / 1024 / 1024).toFixed(2)} Mo`;
const outfits = fs.readdirSync(charDir).filter((f) => /^mishka-\w+\.fbx$/.test(f)).map((f) => f.slice(7, -4));

for (const outfit of outfits) {
  const obj = loadFbx(path.join(charDir, `mishka-${outfit}.fbx`));
  obj.animations = [];
  obj.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    let g = o.geometry;
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv", "skinIndex", "skinWeight"].includes(k)) g.deleteAttribute(k);
    g.clearGroups();
    const uv = g.attributes.uv; // OBJ/FBX convention (origin bottom left) → glTF (top left)
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    o.geometry = mergeVertices(g, 1e-5);
    o.material = new THREE.MeshStandardMaterial({ name: `mishka-${outfit}`, roughness: 0.85, metalness: 0 });
  });
  const jpeg = await sharp(path.join(charDir, `mishka-${outfit}.jpg`)).resize(1024, 1024).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  const glb = withJpeg(await exportGlb(obj), jpeg);
  fs.writeFileSync(path.join(OUT, `${outfit}.glb`), glb);
  console.log(`${outfit}.glb`, kb(glb.length));
}

const animFiles = fs.readdirSync(animDir);
let skeleton = null;
const clips = [];
for (const [name, base] of Object.entries(CLIPS)) {
  const file = animFiles.find((f) => f === `${base}.fbx`) ?? animFiles.find((f) => f.startsWith(base) && f.endsWith(".fbx"));
  if (!file) { console.warn("missing clip:", base); continue; }
  const obj = loadFbx(path.join(animDir, file));
  skeleton ??= obj;
  const clip = obj.animations[0];
  clip.name = name;
  if (name === "walk") { // walk in place: the visit moves her, not the clip
    const t = clip.tracks.find((tr) => /Hips\.position$/.test(tr.name));
    for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; }
  }
  clips.push(clip);
}
const anims = await exportGlb(skeleton, clips);
fs.writeFileSync(path.join(OUT, "anims.glb"), anims);
console.log("anims.glb", kb(anims.length), clips.map((c) => `${c.name} ${c.duration.toFixed(1)}s`).join(", "));

// Still picture and views, drawn by three in Chromium.
const { chromium } = await mod("@playwright/test/index.mjs").catch(() => mod("playwright-core/index.mjs"));
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
await page.route("http://mishka.local/**", (route) => {
  const u = new URL(route.request().url()).pathname;
  const file = u.startsWith("/nm/") ? path.join(ROOT, "node_modules", u.slice(4)) : path.join(OUT, u.slice(1));
  const type = file.endsWith(".js") ? "text/javascript" : file.endsWith(".html") ? "text/html" : "application/octet-stream";
  route.fulfill({ body: u === "/" ? `<!doctype html><script type="importmap">{"imports":{"three":"/nm/three/build/three.module.js","three/addons/":"/nm/three/examples/jsm/"}}</script><body style="margin:0;background:transparent"></body>` : fs.readFileSync(file), contentType: u === "/" ? "text/html" : type });
});
await page.goto("http://mishka.local/");
const shoot = async (outfit, angle, w, h) => {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(async ({ outfit, angle, w, h }) => {
    const THREE = await import("three");
    const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
    document.body.innerHTML = "";
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    r.setSize(w, h); r.outputColorSpace = THREE.SRGBColorSpace; document.body.appendChild(r.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(1, 2, 3); scene.add(sun);
    const loader = new GLTFLoader();
    const [m, a] = await Promise.all([loader.loadAsync(`/${outfit}.glb`), loader.loadAsync("/anims.glb")]);
    const mixer = new THREE.AnimationMixer(m.scene);
    mixer.clipAction(a.animations.find((c) => c.name === "idle")).play(); mixer.update(0.5);
    m.scene.rotation.y = angle; scene.add(m.scene); m.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(m.scene), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const cam = new THREE.PerspectiveCamera(20, w / h, 0.1, 100);
    cam.position.set(c.x, c.y, c.z + (s.y * 1.08) / (2 * Math.tan((10 * Math.PI) / 180))); cam.lookAt(c);
    r.render(scene, cam);
  }, { outfit, angle, w, h });
  return page.screenshot({ omitBackground: true });
};
const still = await shoot(outfits.includes("sweat") ? "sweat" : outfits[0], 0, 300, 512);
fs.writeFileSync(path.join(OUT, "mishka.webp"), await sharp(still).webp({ quality: 85, alphaQuality: 90 }).toBuffer());
console.log("mishka.webp", kb(fs.statSync(path.join(OUT, "mishka.webp")).size));
if (viewsDir) {
  fs.mkdirSync(viewsDir, { recursive: true });
  for (const outfit of outfits) {
    const shots = [];
    for (const angle of [0, Math.PI / 4, Math.PI / 2, Math.PI]) shots.push(await shoot(outfit, angle, 300, 512));
    await sharp({ create: { width: 1200, height: 512, channels: 4, background: "#ffffff" } })
      .composite(shots.map((input, i) => ({ input, left: i * 300, top: 0 }))).png()
      .toFile(path.join(viewsDir, `vues-${outfit}.png`));
  }
}
await browser.close();
