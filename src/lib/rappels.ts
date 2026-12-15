import { accord } from "./genre";
import type { Gender } from "./types";

// Rappels du logiciel PC (et plus tard d'Android) : notifications locales, rien n'est envoyé par le serveur.
// Demain à 18 h après la dernière visite, puis 3 jours après si l'élève n'est pas revenu·e. Ils sont recalculés
// à chaque visite (le rappel du lendemain repart donc de la nouvelle visite).

export type EtatRappels = { lastVisitDay: string | null; streak: number; prenom: string | null; gender: Gender };
export type Rappel = { id: number; dans: number; titre: string; texte: string };

/** 18 h (heure locale), `jours` jours après le jour `jour` (AAAA-MM-JJ). */
function a18h(jour: string, jours: number): number {
  const [a, m, j] = jour.split("-").map(Number);
  return new Date(a, m - 1, j + jours, 18, 0).getTime();
}

export function prochainsRappels(etat: EtatRappels, maintenant: number): Rappel[] {
  if (!etat.lastVisitDay) return [];
  const toi = etat.prenom ? `, ${etat.prenom}` : "";
  const serie = etat.streak > 0 ? `Ta série de ${etat.streak} jour${etat.streak > 1 ? "s" : ""} t’attend : un exercice suffit pour la garder.` : "Un petit exercice aujourd’hui ? Kya t’attend.";
  const rappels: Rappel[] = [
    { id: 1, dans: a18h(etat.lastVisitDay, 1) - maintenant, titre: `On code un peu${toi} ?`, texte: serie },
    {
      id: 2,
      dans: a18h(etat.lastVisitDay, 3) - maintenant,
      titre: "Kya s’ennuie…",
      texte: `Ça fait 3 jours ! Tu es ${accord(etat.gender, "prêt ", "prête ", "prêt·e ")}à reprendre là où tu t’étais arrêté${accord(etat.gender, "", "e", "·e")} ? Cinq minutes suffisent.`,
    },
  ];
  return rappels.filter((r) => r.dans > 0);
}
