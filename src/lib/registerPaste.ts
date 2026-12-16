import { useAppStore } from "@/store/useAppStore";
import { accord } from "./genre";
import { mishkaSay } from "./mishkaSay";
import { PASTE_LIMIT, pasteStatus } from "./pasteQuota";

/** Un collage de code dans un exercice : compté (5 par 24 h), noté dans le parcours, et Mishka le rappelle. `blockedUntil` : refusé. */
export function registerPaste(exerciseId: string): { left: number; blockedUntil?: undefined } | { blockedUntil: string; left?: undefined } {
  const s = useAppStore.getState();
  const now = Date.now();
  const st = pasteStatus(s.pasteTimes ?? [], now);
  if (!st.allowed) {
    const at = new Date(st.nextAt!).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    mishkaSay({
      stern: true,
      text: `Stop ! Tu as déjà collé du code ${PASTE_LIMIT} fois en 24 h. Prochain collage possible à ${at}. D'ici là, tape-le toi-même : c'est comme ça qu'on apprend !`,
    });
    return { blockedUntil: at };
  }
  s.recordPasteTime(now);
  s.recordUsedPaste(exerciseId);
  const left = st.left - 1;
  mishkaSay({
    text: `Hé, je t'ai ${accord(s.gender, "vu", "vue", "vu·e")} coller du code ! Ce sera noté dans ton parcours (« Code collé »). Fais attention la prochaine fois : tape-le toi-même. ${
      left ? `Il te reste ${left} collage${left > 1 ? "s" : ""} sur 24 h.` : "C'était ton dernier collage pour 24 h."
    }`,
  });
  return { left };
}
