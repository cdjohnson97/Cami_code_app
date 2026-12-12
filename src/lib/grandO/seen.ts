// Le voyage du grand O se lance tout seul la première fois qu'on ouvre son chapitre (avant le cours
// écrit). « Déjà vu » est gardé sur l'appareil, comme kyaStorySeen : ✕ ramène au chapitre sans
// relancer le voyage. Le bouton 🚀 du chapitre permet de le revoir.
const KEY = "cami_grand_o_seen";

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export const voyageSeen = (chapterId: string) => typeof window !== "undefined" && read().includes(chapterId);

export function markVoyageSeen(chapterId: string) {
  try {
    const all = read();
    if (!all.includes(chapterId)) localStorage.setItem(KEY, JSON.stringify([...all, chapterId]));
  } catch {
    /* stockage indisponible : le voyage se relancera, rien de grave */
  }
}
