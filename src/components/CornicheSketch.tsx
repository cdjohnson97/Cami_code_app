/**
 * Le pont de la Corniche (Brazzaville), au crayon : le troisième croquis fourni par l'utilisateur
 * (avec une photo du pont), redessiné trait par trait comme la tour Nabemba (`NabembaSketch`) et les
 * tours jumelles (`TwinTowersSketch`). On y voit deux pylônes en H, les haubans en éventail, le tablier
 * légèrement bombé avec son garde-corps et ses lampadaires, les piles des viaducs d'accès. Derrière, la
 * rive, ses maisons et ses buissons ; devant, le fleuve Congo, deux pirogues, des oiseaux. Seulement des
 * traits, `currentColor`.
 */

import { pencil, PencilSketch, type Pt } from "./sketch/pencil";

const { rand, line, arc, strokes } = pencil(2024); // (la graine du hasard : la changer change tout le dessin)

const PYLONS = [640, 1360];
const TOP = 72; // la pointe des pylônes
const BANK = 640; // le haut du quai
const WATER = 664; // le bord du fleuve
/** le dessus du tablier, un peu bombé au milieu */
const deck = (x: number) => 470 - 14 * Math.exp(-(((x - 1000) / 650) ** 2));
const DECK_H = 18;
const PARAPET = 11;

// ── Les pylônes : deux jambes de chaque côté (une épaisse, un creux), qui s'écartent vers le bas ─────
// Le tablier passe devant : les jambes s'arrêtent à son garde-corps et reprennent dessous.
for (const px of PYLONS) {
  const top = deck(px) - PARAPET - 2;
  const under = deck(px) + DECK_H + 2;
  for (const s of [-1, 1]) {
    const outer: Pt[] = [[px + s * 13, 86], [px + s * 15, 240], [px + s * 25, 465], [px + s * 38, BANK]];
    const inner: Pt[] = [[px + s * 4, 94], [px + s * 5, 240], [px + s * 12, 465], [px + s * 22, BANK]];
    for (const [leg, w] of [[outer, 2.4], [inner, 1.6]] as const) {
      const at = (y: number): Pt => {
        for (let i = 0; i < leg.length - 1; i++) {
          const [x0, y0] = leg[i];
          const [x1, y1] = leg[i + 1];
          if (y <= y1) return [x0 + ((x1 - x0) * (y - y0)) / (y1 - y0), y];
        }
        return leg[leg.length - 1];
      };
      line([leg[0], leg[1], at(top)], w, 0.9, 0, 1, w > 2);
      line([at(under), leg[3]], w, 0.9, 0, 1, w > 2);
    }
    // l'ombre de la jambe de droite : quelques hachures
    if (s > 0) for (let y = 110; y < BANK - 8; y += 16) if (y < top - 4 || y > under + 4) {
      const k = (y - 86) / (BANK - 86);
      line([[px + 6 + 8 * k, y], [px + 13 + 16 * k, y - 7]], 0.8, 0.35, 0, 0.4);
    }
  }
  // la pointe et les deux traverses
  line([[px - 13, 86], [px, TOP], [px + 13, 86]], 2, 0.9, 0, 1);
  for (const y of [236, 248]) line([[px - 6, y], [px + 6, y]], 1.3, 0.8, 0);
  for (const y of [520, 534]) line([[px - 19, y], [px + 19, y]], 1.4, 0.8, 0);
  // la semelle, au ras de l'eau
  line([[px - 56, BANK], [px - 56, WATER], [px + 56, WATER], [px + 56, BANK]], 1.8, 0.85, 0);
  for (let x = px - 50; x < px + 50; x += 12) line([[x, WATER - 2], [x + 10, BANK + 4]], 0.7, 0.3, 0, 0.4);
}

// ── Le tablier : poutre, garde-corps, sous-face hachurée ─────────────────────────────────────────────
const pts = (dy: number, x0 = -20, x1 = 2020): Pt[] => {
  const out: Pt[] = [];
  for (let x = x0; x <= x1; x += 80) out.push([x, deck(x) + dy]);
  return out;
};
line(pts(0), 2.4, 0.9, 1, 1.2, true);
line(pts(DECK_H), 2.2, 0.9, 1, 1.2, true);
line(pts(9), 0.9, 0.4, 1, 0.8);
line(pts(-PARAPET), 1.3, 0.75, 3, 0.8);
for (let x = -10; x < 2020; x += 22) line([[x, deck(x) - PARAPET], [x, deck(x) - 1]], 0.7, 0.45, 3, 0.3);
for (let x = -14; x < 2020; x += 15) line([[x, deck(x) + DECK_H], [x + 9, deck(x) + DECK_H - 8]], 0.7, 0.3, 1, 0.4);
// les lampadaires
for (let x = 30; x < 2000; x += 96) {
  if (PYLONS.some((p) => Math.abs(x - p) < 50)) continue;
  const y = deck(x) - PARAPET;
  line([[x, y], [x, y - 30], [x + 3, y - 34], [x + 10, y - 34]], 1, 0.7, 3, 0.4);
  arc(x + 11, y - 32, 3, 2, 0, Math.PI * 2, 0.8, 0.6, 3);
}
// les piles des viaducs d'accès
for (let x = 40; x < 2000; x += 120) {
  if (x > 230 && x < 1770) continue;
  const yb = deck(x) + DECK_H;
  for (const dx of [-8, 8]) line([[x + dx, yb], [x + dx * 1.2, BANK]], 1.4, 0.8, 1, 0.8);
  line([[x - 14, yb + 6], [x + 14, yb + 6]], 1.2, 0.7, 1, 0.5);
}

// ── Les haubans : une douzaine par côté, en éventail du haut du pylône au tablier ─────────────────────
for (const px of PYLONS)
  for (const s of [-1, 1])
    for (let k = 0; k < 12; k++) {
      const bx = px + s * (58 + k * 23);
      line([[px + s * 3, 100 + k * 11], [bx, deck(bx) - PARAPET]], 1, 0.75, 2, 0.5);
    }

// ── La rive d'en face : le quai, les maisons, les buissons, les collines au loin ─────────────────────
line([[-20, BANK], [2020, BANK]], 1.8, 0.8, 4, 1);
line([[-20, WATER], [2020, WATER]], 1.5, 0.7, 4, 1);
for (let x = 0; x < 2000; x += 46 + rand() * 30) if (!PYLONS.some((p) => Math.abs(x - p) < 62)) line([[x, BANK + 3], [x + 1, WATER - 3]], 0.7, 0.35, 4, 0.4);
line([[-20, 572], [300, 556], [620, 566], [940, 548], [1260, 562], [1580, 546], [2020, 560]], 0.9, 0.25, 4, 2);
for (const [x, w] of [[90, 70], [420, 64], [790, 76], [905, 58], [1110, 70], [1230, 60], [1520, 74], [1880, 62]] as const) {
  const y = BANK - 4;
  const h = 34;
  if (PYLONS.some((p) => x < p + 60 && x + w > p - 60)) continue;
  line([[x, y], [x, y - h], [x + w, y - h], [x + w, y]], 1.1, 0.7, 4, 0.6);
  line([[x - 5, y - h], [x + 10, y - h - 16], [x + w - 10, y - h - 16], [x + w + 5, y - h]], 1.1, 0.7, 4, 0.6);
  for (let r = x + 2; r < x + w; r += 7) line([[r, y - h - 1], [r + 6, y - h - 13]], 0.6, 0.3, 4, 0.3);
  for (const wx of [x + 10, x + w - 22]) line([[wx, y - 24], [wx + 12, y - 24], [wx + 12, y - 12], [wx, y - 12], [wx, y - 24]], 0.8, 0.55, 4, 0.3);
}
for (let x = 10; x < 2000; x += 70 + rand() * 90) {
  if (PYLONS.some((p) => Math.abs(x - p) < 70)) continue;
  const r = 10 + rand() * 12;
  const loops: Pt[] = [];
  for (let i = 0; i <= 22; i++) {
    const a = (i / 22) * Math.PI * 4.4;
    loops.push([x + (i / 22) * r * 2.4 + Math.cos(a) * r * 0.55, BANK - 6 - r * 0.6 + Math.sin(a) * r * 0.5]);
  }
  line(loops, 0.8, 0.4, 4, 0.6);
}

// ── Le fleuve : des traits couchés, plus longs et plus espacés vers le bas, et les reflets des pylônes ──
for (let y = WATER + 14, gap = 9; y < 820; y += gap, gap *= 1.08)
  for (let x = rand() * 160 - 80; x < 2000; x += 120 + rand() * 300) {
    const len = (40 + rand() * 170) * (0.6 + (y - WATER) / 220);
    line([[x, y], [x + len, y + (rand() - 0.5) * 2]], 0.8, 0.22 + rand() * 0.25, 5, 0.6);
  }
for (const px of PYLONS)
  for (let y = WATER + 12; y < 760; y += 11) {
    const w = 26 * (1 - (y - WATER) / 140);
    line([[px - w + (rand() - 0.5) * 8, y], [px + w + (rand() - 0.5) * 8, y]], 1, 0.22, 5, 0.6);
  }
// deux pirogues, chacune avec son piroguier debout et sa perche
for (const [x, y, s, dir] of [[470, 742, 1, 1], [1530, 788, 1.25, -1]] as const) {
  const X = (dx: number) => x + dir * dx * s;
  line([[X(-70), y - 6], [X(-50), y + 8], [X(30), y + 10], [X(66), y - 8]], 1.6, 0.85, 5, 0.5, true);
  line([[X(-56), y], [X(58), y]], 0.8, 0.45, 5, 0.3);
  line([[X(-4), y], [X(-2), y - 22 * s]], 1.4, 0.85, 5, 0.3);
  line([[X(-8), y - 22 * s], [X(4), y - 22 * s], [X(3), y - 42 * s], [X(-7), y - 42 * s], [X(-8), y - 22 * s]], 1.1, 0.8, 5, 0.3);
  arc(X(-2), y - 50 * s, 6 * s, 6 * s, 0, Math.PI * 2, 1.2, 0.85, 5);
  line([[X(-1), y - 38 * s], [X(10), y - 44 * s], [X(-24), y + 22 * s]], 1.2, 0.8, 5, 0.3);
  line([[X(-74), y + 4], [X(-110), y + 2]], 0.8, 0.35, 5, 0.6);
  line([[X(-70), y + 12], [X(-128), y + 15]], 0.8, 0.3, 5, 0.6);
}

// ── Le ciel : deux nuages légers et des oiseaux ──────────────────────────────────────────────────────
for (const [cx, cy, w] of [[300, 150, 300], [1700, 120, 340], [1000, 40, 220]] as const) {
  const top: Pt[] = [];
  for (let i = 0; i <= 8; i++) top.push([cx - w / 2 + (w * i) / 8, cy - Math.sin((i / 8) * Math.PI) * (24 + rand() * 16)]);
  line(top, 0.9, 0.35, 6, 1);
  line([[cx - w / 2 + 12, cy + 3], [cx + w / 2 - 12, cy + 5]], 0.8, 0.28, 6, 1);
  for (let x = cx - w / 2 + 30; x < cx + w / 2 - 30; x += 11) {
    const h = Math.sin(((x - cx + w / 2) / w) * Math.PI) * 26;
    line([[x, cy + 2], [x + 8, cy + 2 - h * 0.7]], 0.6, 0.2, 6, 0.3);
  }
}
for (const [x, y, s] of [[420, 260, 1], [470, 300, 0.8], [1080, 200, 1.1], [1660, 260, 1], [1720, 300, 0.8], [1800, 230, 0.9]] as const) {
  line([[x - 12 * s, y - 4 * s], [x - 5 * s, y - 6 * s], [x, y + 2 * s]], 1.2, 0.7, 6, 0.4);
  line([[x, y + 2 * s], [x + 5 * s, y - 6 * s], [x + 12 * s, y - 4 * s]], 1.2, 0.7, 6, 0.4);
}

const ORDERS = 7;

export function CornicheSketch({ className, style, draw = true }: { className?: string; style?: React.CSSProperties; draw?: boolean }) {
  // the pylons first, then the deck, the stays, the details, the bank, the river, the sky last
  return <PencilSketch strokes={strokes} orders={ORDERS} viewBox="0 0 2000 830" className={className} style={style} draw={draw} seconds={2.4} />;
}
