/**
 * Les tours jumelles de Mpila (Brazzaville), au crayon : le second croquis fourni par l'utilisateur,
 * redessiné trait par trait comme la tour Nabemba (`NabembaSketch`) : deux tours, chacune faite d'une
 * lame à pans coupés collée à un cylindre coiffé d'un dôme, quadrillées de fenêtres, avec un bandeau
 * à mi-hauteur ; entre elles, le bâtiment bas en verre et son jet d'eau ; devant, l'allée, les
 * réverbères, les palmiers, les arbres et un trépied ; dans le ciel, des nuages, des feuilles et des
 * oiseaux portés par le vent. Seulement des traits, `currentColor`.
 */

import { pencil, PencilSketch, type Pt } from "./sketch/pencil";

const { rand, line, arc, strokes } = pencil(1960); // (l'indépendance du Congo)

/** Une courbe de Bézier quadratique, en points (pour les palmes). */
function quad(p0: Pt, c: Pt, p1: Pt, n = 8): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]);
  }
  return out;
}

// ── Les tours ─────────────────────────────────────────────────────────────────────────────────
// Une tour : sa largeur va de `xl` à `xr`, en haut (Y0) puis en bas (Y1) : la perspective d'en bas.
// `u` traverse la tour de la lame (0) au cylindre (1) ; la tour de droite est le miroir.
type Tower = { xl: [number, number]; xr: [number, number]; mirror: boolean };
const Y0 = 165; // haut du cylindre
const Y1 = 995; // pied
const SLAB_TOP = 128;
const LEFT: Tower = { xl: [600, 540], xr: [880, 868], mirror: false };
const RIGHT: Tower = { xl: [1118, 1132], xr: [1400, 1446], mirror: true };
const UC = 0.71; // centre du cylindre
const UR = 0.29; // son rayon
const RY = 15; // l'ellipse des étages
const BAND = [522, 546]; // le bandeau à mi-hauteur

function X(t: Tower, u: number, y: number) {
  const k = (y - Y0) / (Y1 - Y0);
  const l = t.xl[0] + (t.xl[1] - t.xl[0]) * k;
  const r = t.xr[0] + (t.xr[1] - t.xr[0]) * k;
  return l + (r - l) * (t.mirror ? 1 - u : u);
}
const width = (t: Tower, y: number) => Math.abs(X(t, 1, y) - X(t, 0, y));

// ── Ce qui est caché : sans aplat, un trait derrière un bâtiment doit s'arrêter à son bord ───────
/** le bâtiment de verre et ses ailes (devant le pied des tours) */
const inHall = (x: number, y: number) => (x > 763 && x < 1227 && y > 738) || (x > 688 && x < 1302 && y > 798);
/** une tour (avec son dôme) */
function inTower(t: Tower, x: number, y: number) {
  if (y > Y1) return false;
  const a = Math.min(X(t, 0, y), X(t, 1, y));
  const b = Math.max(X(t, 0, y), X(t, 1, y));
  if (y >= SLAB_TOP && x > a - 2 && x < b + 2) return true;
  const cx = X(t, UC, Y0);
  const r = UR * width(t, Y0);
  return ((x - cx) / r) ** 2 + ((y - Y0) / 62) ** 2 < 1;
}
/** ce qui est devant les tours : les deux palmiers et les arbres au pied des tours */
const PALMS = [[1352, 988, 122], [1478, 992, 134]] as const;
const inFront = (x: number, y: number) =>
  PALMS.some(([px, py, h]) => (((x - px) / 82) ** 2 + ((y - (py - h + 6)) / 40) ** 2 < 1) || (Math.abs(x - px + 3) < 6 && y > py - h && y < py)) ||
  ((x - 520) / 55) ** 2 + ((y - 940) / 60) ** 2 < 1 ||
  ((x - 1480) / 40) ** 2 + ((y - 950) / 40) ** 2 < 1;
const behind = (x: number, y: number) => inHall(x, y) || inFront(x, y);
const inTowers = (x: number, y: number) => inTower(LEFT, x, y) || inTower(RIGHT, x, y) || inHall(x, y);

/** Un trait, sans ses parties cachées (recoupé tous les ~6 px, en morceaux visibles). */
function seen(pts: Pt[], hidden: (x: number, y: number) => boolean, w: number, o: number, order: number, shake = 1.2) {
  let run: Pt[] = [];
  const flush = () => {
    if (run.length > 1) line(run, w, o, order, shake);
    run = [];
  };
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[Math.min(i + 1, pts.length - 1)];
    const n = i === pts.length - 1 ? 1 : Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6));
    for (let j = 0; j < n; j++) {
      const p: Pt = [x0 + ((x1 - x0) * j) / n, y0 + ((y1 - y0) * j) / n];
      if (hidden(p[0], p[1])) flush();
      else run.push(p);
    }
  }
  flush();
}
/** Un arc d'ellipse, sans ses parties cachées. */
function seenArc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, hidden: (x: number, y: number) => boolean, w: number, o: number, order: number) {
  const pts: Pt[] = [];
  const n = Math.max(6, Math.round((Math.abs(a1 - a0) * (rx + ry)) / 10));
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  seen(pts, hidden, w, o, order, 1);
}

function tower(t: Tower) {
  const cyl = (y: number) => ({ cx: X(t, UC, y), r: UR * width(t, y) });
  // the part of the cylinder the slab does not hide: angles [a, b] (0 = right, π/2 = front)
  const span = (y: number) => {
    const { cx, r } = cyl(y);
    const th = Math.acos(Math.max(-1, Math.min(1, (X(t, 0.5, y) - cx) / r)));
    return t.mirror ? ([th, Math.PI] as const) : ([0, th] as const);
  };
  const ring = (y: number, w: number, o: number, order: number) => {
    const { cx, r } = cyl(y);
    const [a, b] = span(y);
    seenArc(cx, y, r, RY, a, b, behind, w, o, order);
  };

  // la lame : ses trois arêtes, et son toit
  for (const [u, w] of [[0, 2.4], [0.3, 1.8], [0.5, 2]] as const) seen([[X(t, u, SLAB_TOP), SLAB_TOP], [X(t, u, Y1), Y1]], behind, w, 0.9, 0, 1);
  line([[X(t, 0, SLAB_TOP), SLAB_TOP], [X(t, 0.3, SLAB_TOP), SLAB_TOP - 4]], 2, 0.85, 0, 1);
  line([[X(t, 0.3, SLAB_TOP), SLAB_TOP - 4], [X(t, 0.5, SLAB_TOP), SLAB_TOP + 1]], 2, 0.85, 0, 1);
  line([[X(t, 0.02, SLAB_TOP + 10), SLAB_TOP + 9], [X(t, 0.48, SLAB_TOP + 10), SLAB_TOP + 10]], 1, 0.5, 3, 1);

  // le cylindre : son bord extérieur, son pied, son haut (devant et derrière)
  const outer: Pt[] = [];
  for (let y = Y0; y <= Y1; y += 82) outer.push([X(t, 1, y) + (t.mirror ? 0 : 0), y]);
  outer.push([X(t, 1, Y1), Y1]);
  seen(outer, behind, 2.4, 0.9, 0, 1);
  {
    const { cx, r } = cyl(Y0);
    const [a, b] = span(Y0);
    arc(cx, Y0, r, RY + 3, a, b, 2, 0.85, 0, true);
    // the back of the rim, where the slab doesn't hide it
    if (t.mirror) arc(cx, Y0, r, RY + 3, Math.PI, 2 * Math.PI - a, 1.6, 0.75, 0);
    else arc(cx, Y0, r, RY + 3, -b, 0, 1.6, 0.75, 0);
    // le dôme, et le petit chapeau au sommet
    const keep = (x: number) => (t.mirror ? x <= X(t, 0.5, Y0) + 4 : x >= X(t, 0.5, Y0) - 4);
    for (const [h, k, w, o] of [[58, 0.93, 1.8, 0.85], [44, 0.78, 1, 0.5], [28, 0.6, 0.9, 0.45]] as const) {
      const pts: Pt[] = [];
      for (let i = 0; i <= 22; i++) {
        const a2 = Math.PI + (Math.PI * i) / 22;
        const x = cx + r * k * Math.cos(a2);
        if (keep(x)) pts.push([x, Y0 - 2 + h * Math.sin(a2)]);
      }
      if (pts.length > 2) line(pts, w, o, 3, 1);
    }
    arc(cx + (t.mirror ? 6 : -6), Y0 - 58, 22, 6, 0, Math.PI * 2, 1.2, 0.7, 3);
    line([[cx + (t.mirror ? 6 : -6), Y0 - 64], [cx + (t.mirror ? 6 : -6), Y0 - 78]], 1.2, 0.7, 3, 0.6);
  }
  // ses côtes verticales
  for (let i = 1; i < 13; i++) {
    const pts: Pt[] = [];
    for (let y = Y0; y <= Y1; y += 82) {
      const { cx, r } = cyl(y);
      const [a, b] = span(y);
      const th = a + ((b - a) * i) / 13;
      pts.push([cx + r * Math.cos(th), y + RY * Math.sin(th)]);
    }
    seen(pts, behind, i % 3 === 0 ? 1.4 : 1, i % 3 === 0 ? 0.75 : 0.55, 1);
  }
  // les vitrages de la lame (montants)
  for (const u of [0.06, 0.12, 0.18, 0.24, 0.35, 0.4, 0.45]) seen([[X(t, u, SLAB_TOP + 4), SLAB_TOP + 4], [X(t, u, Y1), Y1]], behind, 0.9, 0.5, 1);
  // les étages, sur la lame et autour du cylindre
  for (let y = 152; y < Y1 - 8; y += 23) {
    if (y > BAND[0] - 6 && y < BAND[1] + 6) continue;
    const o = 0.38 + rand() * 0.2;
    seen([[X(t, 0, y), y], [X(t, 0.3, y), y - 3]], behind, 0.8, o, 2);
    seen([[X(t, 0.3, y), y - 3], [X(t, 0.5, y), y]], behind, 0.8, o * 0.85, 2);
    if (y > Y0 + 8) ring(y, 0.8, o, 2);
  }
  // le bandeau
  for (const y of BAND) {
    line([[X(t, 0, y), y], [X(t, 0.3, y), y - 3], [X(t, 0.5, y), y]], 2, 0.85, 3, 1);
    ring(y, 2, 0.85, 3);
  }
  for (let k = 0; k < 26; k++) {
    const u = rand();
    const y = BAND[0] + 3;
    const x = X(t, u, y);
    line([[x, y], [x + 6, y + 18]], 0.8, 0.45, 3, 0.5);
  }
  // l'ombre : hachures du côté du cylindre qui tourne le dos
  for (let k = 0; k < 46; k++) {
    const y = 200 + rand() * 770;
    const { cx, r } = cyl(y);
    const x = cx + (t.mirror ? -1 : 1) * r * (0.45 + rand() * 0.5);
    if (!behind(x, y)) line([[x, y], [x + 8 + rand() * 10, y - 18 - rand() * 20]], 0.8, 0.32, 4, 0.7);
  }
}
tower(LEFT);
tower(RIGHT);

// ── Le bâtiment de verre entre les tours, et son jet d'eau ────────────────────────────────────
const PX = 995;
const PR = 232;
line([[748, 740], [995, 733], [1242, 740]], 2.2, 0.9, 0, 1.2, true); // le toit
line([[760, 752], [995, 746], [1230, 752]], 1, 0.55, 3, 1);
arc(PX, 892, PR, 22, 0, Math.PI, 2.2, 0.9, 0, true); // le pied, qui s'arrondit vers nous
for (const s of [-1, 1]) line([[PX + s * PR, 750], [PX + s * PR, 892]], 2, 0.85, 0, 1);
for (let i = 1; i < 22; i++) {
  const th = (Math.PI * i) / 22;
  const x = PX + PR * Math.cos(th);
  line([[x, 752], [x, 892 + 22 * Math.sin(th)]], i % 2 ? 0.9 : 1.2, i % 2 ? 0.45 : 0.6, 4, 0.8);
}
for (const y of [784, 812]) arc(PX, y, PR, 20, 0.12, Math.PI - 0.12, 1, 0.55, 4);
for (let k = 0; k < 24; k++) {
  const x = 800 + k * 16 + rand() * 6;
  line([[x, 800], [x + 7, 801]], 1, 0.5, 4, 0.5); // l'enseigne
}
// les ailes basses
for (const [a, b] of [[690, 763], [1227, 1300]] as const) {
  line([[a, 800], [b, 800]], 1.6, 0.8, 3, 1);
  line([[a, 800], [a, 912]], 1.6, 0.8, 3, 1);
  for (let x = a + 12; x < b; x += 13) line([[x, 806], [x, 908]], 0.8, 0.4, 4, 0.6);
}
// les auvents de l'entrée
for (const [a, b] of [[832, 906], [1068, 1142]] as const) {
  line([[a, 936], [b, 934]], 1.6, 0.8, 4, 0.8);
  line([[a + 6, 936], [a + 6, 966]], 1, 0.6, 4, 0.5);
  line([[b - 6, 934], [b - 6, 966]], 1, 0.6, 4, 0.5);
}
// le jet d'eau : des gerbes qui montent et retombent
arc(PX, 968, 72, 10, 0, Math.PI * 2, 1.4, 0.7, 4);
for (let k = 0; k < 26; k++) {
  const s = (k / 25) * 2 - 1;
  const h = 70 + (1 - Math.abs(s)) * 110 + rand() * 30;
  const top: Pt = [PX + s * 34, 962 - h];
  line([[PX + s * 8, 964], [PX + s * 18, 962 - h * 0.6], top, [PX + s * 62, 962 - h * 0.45]], 0.9, 0.55, 4, 1.2);
}

// ── Le sol : l'allée, les réverbères, les palmiers, les arbres ────────────────────────────────
line([[0, 993], [180, 990], [330, 995], [540, 996]], 1.2, 0.55, 5, 2);
line([[1446, 996], [1700, 992], [2000, 990]], 1.2, 0.55, 5, 2);
line([[540, 996], [1446, 996]], 1.4, 0.65, 5, 2);
line([[420, 1130], [700, 1050], [880, 1000]], 1.6, 0.7, 5, 2, true);
line([[1580, 1130], [1300, 1050], [1110, 1000]], 1.6, 0.7, 5, 2, true);
line([[455, 1130], [725, 1056], [892, 1006]], 0.9, 0.45, 5, 1.5);
line([[1545, 1130], [1278, 1056], [1098, 1006]], 0.9, 0.45, 5, 1.5);
line([[985, 1130], [992, 1000]], 1, 0.5, 5, 1.5);
line([[1060, 1130], [1030, 1000]], 0.8, 0.35, 5, 1.5);
for (let k = 0; k < 22; k++) {
  const y = 1012 + rand() * 110;
  const x = 760 + rand() * 470;
  line([[x, y], [x + 30 + rand() * 40, y - 2]], 0.7, 0.25, 5, 1);
}
// un réverbère : le mât, la lanterne, le chapeau
const LAMPS: [number, number, number][] = [
  [128, 1000, 150], [268, 995, 118], [365, 985, 90], [645, 1032, 150], [803, 975, 72],
  [1145, 975, 72], [1263, 1032, 150], [1615, 985, 90], [1730, 990, 112], [1775, 970, 110], [1878, 996, 142],
];
for (const [x, y, h] of LAMPS) {
  const s = h / 150;
  line([[x, y], [x, y - h]], 1.6 * s + 0.4, 0.8, 5, 0.6, true);
  line([[x - 8 * s, y - h], [x + 8 * s, y - h], [x + 5 * s, y - h - 18 * s], [x - 5 * s, y - h - 18 * s], [x - 8 * s, y - h]], 1.2, 0.8, 5, 0.4);
  line([[x - 8 * s, y - h - 18 * s], [x, y - h - 26 * s], [x + 8 * s, y - h - 18 * s]], 1.2, 0.8, 5, 0.4);
  line([[x - 6 * s, y - 4], [x + 6 * s, y - 4]], 1.2, 0.7, 5, 0.4);
}
// les palmiers
for (const [x, y, h] of PALMS) {
  const top: Pt = [x - 6, y - h];
  line([[x, y], [x - 4, y - h / 2], top], 2, 0.8, 5, 1, true);
  for (let k = 0; k < 6; k++) line([[x - 2, y - 14 - k * 18], [x + 6, y - 20 - k * 18]], 0.8, 0.5, 5, 0.4);
  // the fronds: they rise a little, then droop, with leaflets hanging from them
  for (const deg of [-172, -145, -118, -92, -66, -38, -10, 158, 22]) {
    const a = ((deg + (rand() - 0.5) * 10) * Math.PI) / 180;
    const len = 58 + rand() * 20;
    const up = Math.sin(a) < 0;
    // outwards along `a`, bending down under its own weight
    const c: Pt = [top[0] + Math.cos(a) * len * 0.55, top[1] + Math.sin(a) * len * 0.6 - (up ? 8 : 0)];
    const end: Pt = [top[0] + Math.cos(a) * len, top[1] + Math.sin(a) * len * 0.35 + len * 0.35];
    const frond = quad(top, c, end, 9);
    line(frond, 1.3, 0.75, 5, 0.5);
    const side = Math.cos(a) < 0 ? -1 : 1;
    for (let j = 3; j <= 8; j++) {
      const q = frond[j];
      line([q, [q[0] + side * 3, q[1] + 6 + j]], 0.7, 0.45, 5, 0.3);
    }
  }
}
// un arbre : une couronne bosselée, son tronc, quelques boucles de feuillage dedans
function tree(cx: number, cy: number, rx: number, ry: number) {
  const pts: Pt[] = [];
  const ph = rand() * 6;
  for (let i = 0; i <= 40; i++) {
    const a = Math.PI * 0.95 + (Math.PI * 1.1 * i) / 40;
    const k = 1 + 0.1 * Math.sin(a * 9 + ph) + (rand() - 0.5) * 0.06;
    pts.push([cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)]);
  }
  line(pts, 1.3, 0.7, 5, 1.2);
  line([[cx - 6, cy + ry * 0.25], [cx - 4, cy + ry * 1.2]], 1.6, 0.7, 5, 1);
  line([[cx + 8, cy + ry * 0.25], [cx + 10, cy + ry * 1.2]], 1.6, 0.7, 5, 1);
  for (let k = 0; k < Math.round(rx / 7); k++) {
    const a = Math.PI + rand() * Math.PI;
    const d = 0.25 + rand() * 0.6;
    const x = cx + rx * d * Math.cos(a);
    const y = cy + ry * d * Math.sin(a) + ry * 0.2;
    arc(x, y, 9 + rand() * 8, 6 + rand() * 4, Math.PI * 1.1, Math.PI * 1.9, 0.8, 0.4, 5);
  }
}
for (const [cx, cy, rx, ry] of [
  [70, 830, 120, 120], [240, 870, 100, 85], [410, 905, 78, 62], [520, 925, 55, 45],
  [1930, 790, 120, 130], [1735, 880, 92, 70], [1590, 915, 70, 48], [1480, 940, 40, 30],
] as const)
  tree(cx, cy, rx, ry);
// le trépied, au milieu de l'allée
line([[806, 1012], [788, 1098]], 1.3, 0.8, 5, 0.6);
line([[811, 1012], [812, 1104]], 1.3, 0.8, 5, 0.6);
line([[816, 1012], [834, 1094]], 1.3, 0.8, 5, 0.6);
line([[799, 994], [823, 994], [823, 1012], [799, 1012], [799, 994]], 1.3, 0.8, 5, 0.4);
// l'herbe et les fleurs du premier plan
for (let k = 0; k < 90; k++) {
  const left = k % 2 === 0;
  const x = left ? rand() * 430 : 1570 + rand() * 430;
  const y = 1010 + rand() * 120;
  const a = -Math.PI / 2 + (rand() - 0.5) * 0.9;
  const l = 10 + rand() * 18;
  line([[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]], 0.8, 0.45, 5, 0.6);
}
for (let k = 0; k < 18; k++) {
  const x = k % 2 ? 30 + rand() * 380 : 1600 + rand() * 380;
  const y = 1030 + rand() * 90;
  arc(x, y, 5, 4, 0, Math.PI * 2, 0.9, 0.55, 5);
}

// ── Le ciel : nuages, vent, feuilles et oiseaux ───────────────────────────────────────────────
function cloud(cx: number, cy: number, w: number) {
  // a row of round puffs, bigger in the middle, and a soft wavy base: drawn only where no tower is
  const pts: Pt[] = [];
  let x = cx - w / 2;
  while (x < cx + w / 2) {
    const mid = 1 - Math.abs((x - cx) / (w / 2));
    const r = 10 + mid * 26 + rand() * 10;
    const base = cy + (1 - mid) * 8;
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * 1.05 + (Math.PI * 0.9 * i) / 8;
      pts.push([x + r + r * Math.cos(a), base + r * 0.85 * Math.sin(a)]);
    }
    x += r * (1.2 + rand() * 0.4);
  }
  seen(pts, inTowers, 1.1, 0.55, 6);
  seen([[cx - w / 2 - 10, cy + 10], [cx - w / 6, cy + 4], [cx + w / 6, cy + 12], [cx + w / 2 + 14, cy + 6]], inTowers, 0.8, 0.35, 6);
  // a curl or two inside
  seenArc(cx - w * 0.1, cy - 12, 14, 9, Math.PI * 1.1, Math.PI * 1.9, inTowers, 0.8, 0.35, 6);
}
for (const [cx, cy, w] of [
  [990, 285, 150], [1010, 455, 120], [1040, 600, 190], [960, 690, 120], [1150, 250, 110],
  [330, 300, 210], [470, 590, 190], [170, 500, 170], [1620, 300, 200], [1790, 520, 220], [1560, 640, 150], [1880, 160, 160],
] as const)
  cloud(cx, cy, w);
// le vent : de longues lignes courbes qui balaient le ciel, et quelques tourbillons
for (let k = 0; k < 18; k++) {
  const y = 70 + rand() * 420;
  const x = rand() * 1700;
  const len = 180 + rand() * 260;
  const pts: Pt[] = [];
  for (let i = 0; i <= 10; i++) {
    const p = i / 10;
    pts.push([x + len * p, y + 30 - p * (40 + 20 * Math.sin(p * Math.PI)) - rand() * 2]);
  }
  seen(pts, inTowers, 0.8, 0.3, 6, 1.5);
}
for (const [cx, cy, r] of [[150, 180, 46], [1850, 330, 52], [420, 130, 38]] as const) {
  const pts: Pt[] = [];
  for (let i = 0; i <= 30; i++) {
    const a = (i / 30) * Math.PI * 3.2;
    const k = r * (1 - i / 36);
    pts.push([cx + k * Math.cos(a), cy + k * 0.7 * Math.sin(a)]);
  }
  line(pts, 0.9, 0.38, 6, 1);
}
// les feuilles qui volent
for (let k = 0; k < 34; k++) {
  const x = 40 + rand() * 1920;
  const y = 80 + rand() * 640;
  if (inTowers(x, y) || inTowers(x + 25, y + 25)) continue; // (not on the towers)
  const a = rand() * Math.PI;
  const l = 12 + rand() * 18;
  const p1: Pt = [x + Math.cos(a) * l, y + Math.sin(a) * l];
  const m: Pt = [(x + p1[0]) / 2, (y + p1[1]) / 2];
  const n: Pt = [-Math.sin(a) * l * 0.32, Math.cos(a) * l * 0.32];
  line([[x, y], [m[0] + n[0], m[1] + n[1]], p1, [m[0] - n[0], m[1] - n[1]], [x, y]], 1, 0.65, 6, 0.4);
  line([[x, y], p1], 0.6, 0.4, 6, 0.3);
}
// les oiseaux
for (const [x, y, s] of [[498, 240, 1], [318, 455, 1], [450, 595, 0.8], [918, 600, 0.8], [1470, 342, 1.1], [1660, 395, 1.3], [1765, 400, 1], [425, 745, 0.8]] as const) {
  line([[x - 12 * s, y - 4 * s], [x - 5 * s, y - 6 * s], [x, y + 2 * s]], 1.2, 0.75, 6, 0.4);
  line([[x, y + 2 * s], [x + 5 * s, y - 6 * s], [x + 12 * s, y - 4 * s]], 1.2, 0.75, 6, 0.4);
}

const ORDERS = 7;

export function TwinTowersSketch({ className, style, draw = true }: { className?: string; style?: React.CSSProperties; draw?: boolean }) {
  // the towers first, then their windows, the glass hall and the fountain, the ground, the sky last
  return <PencilSketch strokes={strokes} orders={ORDERS} viewBox="0 40 2000 1090" className={className} style={style} draw={draw} seconds={2.4} />;
}
