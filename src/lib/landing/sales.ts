// Les 30 lignes de l'animation « des chiffres à la décision » (components/landing/Data.tsx). Chaque point est une vente ; il change
// de place à chaque étape. Données inventées.
export const PRODUCTS = ["Mangues", "Ananas", "Safou", "Manioc"];
export const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
const PER_PRODUCT = [12, 6, 5, 3];
const PER_DAY = [3, 3, 2, 4, 5, 9];
const WRONG = 4; // lignes fausses, retirées au nettoyage

const spread = (counts: number[]) => counts.flatMap((n, group) => Array.from({ length: n }, (_, rank) => ({ group, rank })));
const products = spread(PER_PRODUCT), days = spread(PER_DAY);
const COUNT = products.length;

export type Sale = { ok: boolean; product: number; productRank: number; day: number; dayRank: number; at: [x: number, y: number] };
export const SALES: Sale[] = Array.from({ length: COUNT + WRONG }, (_, i) => {
  const p = products[i % COUNT], d = days[(i * 7) % COUNT]; // 7 et 26 n'ont pas de diviseur commun : chaque jour garde son compte
  return { ok: i < COUNT, product: p.group, productRank: p.rank, day: d.group, dayRank: d.rank, at: [40 + ((i * 173) % 560), 40 + ((i * 97 + (i % 4) * 41) % 290)] };
});
export const perProduct = PRODUCTS.map((_, g) => SALES.filter((s) => s.ok && s.product === g).length);
export const perDay = DAYS.map((_, g) => SALES.filter((s) => s.ok && s.day === g).length);
