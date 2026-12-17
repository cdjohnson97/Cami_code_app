import { accord } from "./genre";
import { completedCount, totalExerciseCount } from "./progress";
import { resumePoint, type LastPlace } from "./resume";
import { pathFor, routeForTarget } from "./routes";
import type { Gender } from "./types";

// « Reviens coder » : quand l'élève ne vient plus, Kya lui rappelle où il ou elle s'était arrêté·e. Même texte et mêmes jours
// partout : le serveur l'envoie aux navigateurs et téléphones inscrits (lib/cloud/rappels.ts), le logiciel PC et Android
// le programment eux-mêmes (RappelsNatifs). De plus en plus espacé, puis plus rien : un rappel, pas du harcèlement.

/** Nombre de jours sans venir après lesquels on rappelle. */
export const JOURS_RAPPEL = [1, 2, 3, 7, 14];
export const HEURE_RAPPEL = 18;
export const HEURES_RAPPEL = Array.from({ length: 16 }, (_, i) => i + 7); // 7 h à 22 h
export const isHeureRappel = (v: unknown) => v === null || HEURES_RAPPEL.includes(v as number);

export type EtatEleve = { completed: Record<string, boolean>; code: Record<string, string>; lastPlace: LastPlace | null; streak: number; name: string | null; gender: Gender };
export type MessageRappel = { title: string; body: string; url: string };

/** Le rappel du n-ième jour d'absence ; null si le parcours est fini. */
export function messageRappel(jours: number, e: EtatEleve): MessageRappel | null {
  if (completedCount(e.completed) >= totalExerciseCount()) return null;
  const r = resumePoint(e);
  const toi = e.name ? `, ${e.name}` : "";
  const title =
    jours <= 1 ? `On reprend${toi} ?`
    : jours === 2 ? `Kya t’attend${toi}`
    : jours === 3 ? "Kya s’ennuie…"
    : jours === 7 ? `Ça fait une semaine${toi}`
    : `Toujours ${accord(e.gender, "partant", "partante", "partant·e")} pour coder${toi} ?`;
  const ou =
    r.at !== null && !r.moved
      ? `Tu t’étais arrêté${accord(e.gender, "", "e", "·e")} à « ${r.exercise.title} » (${r.chapter.title}).${r.draft ? " Ton code est gardé." : ""}`
      : `Ton prochain exercice : « ${r.exercise.title} » (${r.chapter.title}).`;
  const envie = jours <= 1 && e.streak > 1 ? `Un exercice suffit pour garder ta série de ${e.streak} jours.` : "Cinq minutes suffisent.";
  return { title, body: `${ou} ${envie}`, url: pathFor(routeForTarget(r.chapterId)) };
}

/** Jour (AAAA-MM-JJ) de cet instant, dans ce fuseau (celui de l'appareil par défaut). */
export const jourDe = (at: number, tz?: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
export const heureDe = (at: number, tz?: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(at));
const ecart = (de: string, a: string) => Math.round((Date.parse(a) - Date.parse(de)) / 86_400_000);

/** Dernier jour où l'élève a travaillé : ouverture de l'appli, exercice touché, VS Code… null : jamais. */
export function dernierJour(visite: string | null | undefined, instants: (number | null | undefined)[], tz?: string): string | null {
  return [visite, ...instants.map((t) => (t ? jourDe(t, tz) : null))].filter((j): j is string => !!j).sort().at(-1) ?? null;
}

/** À cette heure-ci, faut-il rappeler ? Le nombre de jours d'absence, sinon null. Au plus 4 h après l'heure choisie. */
export function rappelDu(dernier: string | null, heure: number | null, maintenant: number, tz?: string): number | null {
  if (!dernier || heure === null) return null;
  const h = heureDe(maintenant, tz);
  const jours = ecart(dernier, jourDe(maintenant, tz));
  return h >= heure && h < heure + 4 && JOURS_RAPPEL.includes(jours) ? jours : null;
}

export type Rappel = { id: number; dans: number; titre: string; texte: string; url: string };

/** Tous les rappels à programmer sur l'appareil, recalculés à chaque visite. */
export function prochainsRappels(e: EtatEleve & { lastVisitDay: string | null; heure: number | null }, maintenant: number): Rappel[] {
  const dernier = dernierJour(e.lastVisitDay, [e.lastPlace?.at]);
  if (!dernier || e.heure === null) return [];
  const [a, m, j] = dernier.split("-").map(Number);
  return JOURS_RAPPEL.flatMap((jours, i) => {
    const dans = new Date(a, m - 1, j + jours, e.heure!, 0).getTime() - maintenant;
    const msg = dans > 0 ? messageRappel(jours, e) : null;
    return msg ? [{ id: i + 1, dans, titre: msg.title, texte: msg.body, url: msg.url }] : [];
  });
}
