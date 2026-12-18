// Le mécanisme d'« attention » des transformers, en tout petit : chaque mot regarde les autres et pèse leur importance
// (softmax des produits scalaires). Les nombres sont choisis à la main pour l'exemple ; un vrai modèle les apprend.
export const PHRASE = ["La", "mangue", "tombe", "car", "elle", "est", "mûre"];

// Trois sens : « de quoi on parle » (un fruit), « ce qui se passe » (une action), « comment c'est » (un état)
const CHERCHE = [[2.2, 0.2, 0], [1.2, 0.8, 1.8], [2.4, 0.6, 0.4], [0.2, 1.6, 1.4], [3, 0.3, 0.4], [1.2, 0, 2.2], [2.6, 0, 0.4]];
const OFFRE = [[0.1, 0, 0], [1.3, 0.1, 0.2], [0.1, 1.3, 0.2], [0, 0.3, 0.1], [0.5, 0, 0.1], [0, 0.2, 0.4], [0.3, 0.1, 1.3]];

/** Pour chaque mot de la phrase, la part d'attention que lui donne le mot `i` (la somme fait 1). */
export function attention(i: number): number[] {
  const scores = OFFRE.map((o) => Math.exp(o.reduce((s, v, k) => s + v * CHERCHE[i][k], 0)));
  const total = scores.reduce((a, b) => a + b, 0);
  return scores.map((s) => s / total);
}
