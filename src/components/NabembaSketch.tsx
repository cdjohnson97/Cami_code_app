/**
 * La tour Nabemba (Brazzaville), au crayon : la version vectorielle du croquis fourni par
 * l'utilisateur, redessinée trait par trait (mêmes proportions, mêmes détails : antennes, côtes
 * verticales, taille légèrement cintrée, socle à deux anneaux, ombre hachurée au sol). Seulement des
 * traits, sans fond : `currentColor`, donc la couleur vient de la page.
 *
 * Le crayon (traits qui tremblent, hasard à graine fixe, tracé à l'affichage) : `sketch/pencil.tsx`.
 */

import { pencil, PencilSketch } from "./sketch/pencil";

const { rand, jitter, line, arc, strokes } = pencil(1958); // (l'année où le Congo-Brazzaville devient république)

// ── Le fût : légèrement cintré (plus étroit vers le milieu, un peu évasé en bas) ──────────────
const CX = 1000;
const TOP = 240;
const BOT = 870;
const radius = (y: number) => 121 + 1.786e-4 * (y - 520) ** 2;
const TOP_RY = 22;
const BOT_RY = 26;

// contours gauche et droit
for (const side of [-1, 1]) {
  const pts: [number, number][] = [];
  for (let y = TOP; y <= BOT; y += 35) pts.push([CX + side * radius(y), y]);
  line(pts, 2.4, 0.9, 0, 1.2, true);
}
// haut (ellipse entière) et bas (moitié avant)
arc(CX, TOP, radius(TOP), TOP_RY, 0, Math.PI * 2, 2.2, 0.9, 0, true);
arc(CX, TOP - 3, radius(TOP) - 14, TOP_RY - 6, Math.PI, Math.PI * 2, 1.2, 0.6, 2);
arc(CX, BOT, radius(BOT), BOT_RY, 0, Math.PI, 2.4, 0.9, 0, true);

// les côtes verticales : sur la moitié avant du cylindre, serrées vers les bords
const RIBS = 24;
for (let i = 1; i < RIBS; i++) {
  const th = -Math.PI / 2 + (Math.PI * i) / RIBS;
  const pts: [number, number][] = [];
  for (let y = TOP; y <= BOT; y += 70) {
    const ry = y < 520 ? TOP_RY : BOT_RY;
    pts.push([CX + radius(y) * Math.sin(th), Math.min(BOT, y) + ry * Math.cos(th)]);
  }
  pts.push([CX + radius(BOT) * Math.sin(th), BOT + BOT_RY * Math.cos(th)]);
  line(pts, i % 3 === 0 ? 1.8 : 1.3, i % 3 === 0 ? 0.85 : 0.7, 1, 1.4, i % 2 === 0);
}
// les étages : quelques arcs légers, interrompus
for (const y of [340, 450, 560, 680, 790]) {
  const r = radius(y);
  const a0 = 0.15 + rand() * 0.5;
  arc(CX, y, r, 20, a0, a0 + 0.6 + rand() * 0.5, 0.9, 0.45, 3);
  const b0 = 1.6 + rand() * 0.6;
  arc(CX, y, r, 20, b0, b0 + 0.5 + rand() * 0.4, 0.9, 0.4, 3);
}
// ombre du fût : hachures serrées sur la droite, croisées par endroits, plus légères à gauche
for (let k = 0; k < 90; k++) {
  const y = 280 + rand() * 560;
  const x = CX + 30 + rand() * (radius(y) - 38);
  line([[x, y], [x + 10 + rand() * 18, y - 22 - rand() * 26]], 1, 0.5, 4, 0.8);
  if (k % 3 === 0) line([[x, y - 20], [x + 16, y + 4]], 0.8, 0.35, 4, 0.8);
}
for (let k = 0; k < 24; k++) {
  const y = 300 + rand() * 520;
  const x = CX - radius(y) + 6 + rand() * 30;
  line([[x, y], [x + 6 + rand() * 8, y - 18 - rand() * 18]], 0.8, 0.3, 4, 0.6);
}
// les petits traits horizontaux des fenêtres, ici et là sur les côtes
for (let k = 0; k < 40; k++) {
  const y = 270 + rand() * 580;
  const th = -1.2 + rand() * 2.4;
  const x = CX + radius(y) * Math.sin(th);
  line([[x - 5, y], [x + 5, y + 1]], 0.8, 0.4, 4, 0.4);
}

// ── Le couronnement : parapet, dôme, antennes ─────────────────────────────────────────────────
line([[930, 236], [930, 207], [1062, 207], [1062, 236]], 1.6, 0.8, 2, 1);
line([[948, 207], [948, 195], [1040, 195], [1040, 207]], 1.3, 0.7, 2, 1);
arc(958, 236, 28, 12, Math.PI, Math.PI * 2, 1.6, 0.8, 2);
// le grand mât, son épaississement et sa petite boule
line([[1003, 205], [1003, 28]], 1.8, 0.9, 2, 0.6);
line([[998, 205], [998, 95], [1008, 95], [1008, 205]], 1.3, 0.75, 2, 0.6);
line([[990, 205], [990, 140]], 1.3, 0.75, 2, 0.6);
arc(990, 130, 6, 12, 0, Math.PI * 2, 1.4, 0.8, 2);
// les autres antennes
for (const [x, y0, y1, lean] of [
  [945, 205, 70, 0],
  [1036, 205, 100, 0],
  [1078, 240, 95, 3],
  [885, 245, 145, -8],
  [1126, 250, 195, 4],
  [1016, 195, 160, 0],
  [972, 195, 150, 0],
  [1057, 205, 172, 0],
  [925, 238, 182, -2],
] as const) {
  line([[x, y0], [x + lean, y1]], 1.2, 0.75, 2, 0.5);
}
// petites tiges serrées sur le toit
for (let x = 935; x <= 1065; x += 9 + rand() * 8) line([[x, 207], [x + jitter(2), 184 - rand() * 14]], 0.9, 0.55, 3, 0.4);
// les grands traits d'esquisse qui rayonnent autour du sommet
line([[780, 213], [1172, 205]], 1, 0.45, 3, 2);
line([[862, 233], [906, 208]], 0.9, 0.4, 3, 1);
line([[1145, 238], [1180, 210]], 0.9, 0.4, 3, 1);
line([[1110, 150], [1150, 120]], 0.8, 0.35, 3, 1);
line([[880, 260], [900, 220]], 0.9, 0.4, 3, 1);

// ── Le socle : un noyau, puis deux anneaux qui s'élargissent ──────────────────────────────────
line([[936, 872], [936, 955]], 1.8, 0.85, 1, 0.8, true);
line([[1066, 872], [1066, 955]], 1.8, 0.85, 1, 0.8, true);
arc(1001, 955, 65, 12, 0, Math.PI, 1.6, 0.8, 1);
for (let x = 1012; x < 1062; x += 7) line([[x, 880], [x + 2, 950]], 0.8, 0.45, 4, 0.5);
// anneau 1 (sa moitié arrière passe derrière le noyau)
arc(CX, 922, 124, 27, Math.PI * 0.98, 4.17, 1.8, 0.85, 1, true);
arc(CX, 922, 124, 27, 5.27, Math.PI * 2.02, 1.8, 0.85, 1, true);
arc(CX, 922, 124, 27, 0, Math.PI * 0.16, 1.6, 0.8, 1);
arc(CX, 922, 124, 27, Math.PI * 0.84, Math.PI, 1.6, 0.8, 1);
line([[876, 922], [878, 962]], 1.6, 0.8, 1, 0.6);
line([[1124, 922], [1122, 962]], 1.6, 0.8, 1, 0.6);
arc(CX, 962, 123, 30, 0, Math.PI, 1.8, 0.85, 1, true);
// anneau 2, plus large et plus bas
arc(CX, 978, 162, 40, Math.PI * 1.05, 3.84, 1.6, 0.8, 1);
arc(CX, 978, 162, 40, 5.58, Math.PI * 1.95, 1.6, 0.8, 1);
// ombre dans le creux entre le noyau et l'anneau
for (let x = 884; x < 934; x += 6) line([[x, 930], [x + 8, 905]], 0.8, 0.4, 4, 0.5);
arc(CX, 978, 162, 40, -0.05, Math.PI * 0.12, 1.6, 0.8, 1);
arc(CX, 978, 162, 40, Math.PI * 0.88, Math.PI * 1.05, 1.6, 0.8, 1);
arc(CX, 1004, 166, 44, 0, Math.PI, 2, 0.85, 1, true);
// les petites stries autour du bord de l'anneau
for (let k = 0; k <= 30; k++) {
  const a = 0.1 + (Math.PI - 0.2) * (k / 30);
  const x = CX + 164 * Math.cos(a);
  const y = 990 + 42 * Math.sin(a);
  line([[x, y - 12], [x + jitter(1.5), y + 10]], 0.8, 0.45, 4, 0.4);
}

// ── Le sol : lignes de fuite et ombre hachurée ────────────────────────────────────────────────
line([[538, 1015], [842, 920]], 1, 0.5, 5, 2);
line([[680, 806], [846, 744]], 1, 0.45, 5, 2);
line([[1150, 815], [1530, 942]], 1, 0.45, 5, 2);
line([[1090, 1072], [1445, 1012]], 1, 0.45, 5, 2);
line([[722, 1112], [930, 1035]], 0.9, 0.4, 5, 2);
line([[900, 1095], [1180, 1085]], 0.9, 0.4, 5, 2);
for (let k = 0; k < 70; k++) {
  const x = 1060 + rand() * 360;
  const y = 905 + rand() * 170 - (x - 1060) * 0.12;
  line([[x, y], [x + 40 + rand() * 60, y - 14 - rand() * 12]], 0.8, 0.38, 5, 1);
}
for (let k = 0; k < 18; k++) {
  const x = 800 + rand() * 150;
  const y = 1000 + rand() * 80;
  line([[x, y], [x + 50 + rand() * 50, y - 22 - rand() * 14]], 0.8, 0.35, 5, 1);
}

const ORDERS = 6;

export function NabembaSketch({ className, style, draw = true }: { className?: string; style?: React.CSSProperties; draw?: boolean }) {
  // the outline first, then the ribs, the top, the details, and the ground last
  return <PencilSketch strokes={strokes} orders={ORDERS} viewBox="520 10 1040 1110" className={className} style={style} draw={draw} />;
}
