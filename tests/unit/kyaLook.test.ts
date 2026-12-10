import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK, FREE_OUTFITS, isLook, isSwatches, lookPalette, MAX_SWATCHES, mix, OUTFITS, withSwatch } from "@/lib/kyaLook";
import { achievements, isUnlocked, unlockHint, unlockProgress } from "@/lib/kyaUnlocks";
import { CURRICULUM, PHASE_ORDER } from "@/lib/curriculum";
import type { Chapter } from "@/lib/types";

const outfit = (id: string) => OUTFITS.find((o) => o.id === id)!;
const allIds = () => PHASE_ORDER.flatMap((p: string) => (CURRICULUM[p].chapters as Chapter[]).flatMap((c) => c.exercises.map((e) => e.id)));
const doneMap = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, true]));

describe("le look de Kya", () => {
  it("propose 4 avatars libres, les autres à débloquer", () => {
    expect(FREE_OUTFITS).toBe(4);
    expect(OUTFITS.length).toBeGreaterThan(4);
    const a = achievements({});
    expect(OUTFITS.filter((o) => isUnlocked(o, a)).map((o) => o.id)).toEqual(["aucune", "casquette", "lunettes", "noeud"]);
  });

  it("débloque le casque après 5 exercices, la toque à la toute fin", () => {
    const ids = allIds();
    expect(isUnlocked(outfit("casque"), achievements(doneMap(ids.slice(0, 4))))).toBe(false);
    expect(unlockHint(outfit("casque"), achievements(doneMap(ids.slice(0, 4))))).toBe("Réussis 5 exercices (encore 1)");
    expect(isUnlocked(outfit("casque"), achievements(doneMap(ids.slice(0, 5))))).toBe(true);
    expect(isUnlocked(outfit("toque"), achievements(doneMap(ids.slice(1))))).toBe(false);
    const all = achievements(doneMap(ids));
    expect(OUTFITS.every((o) => isUnlocked(o, all))).toBe(true);
    expect(all.parts).toBe(PHASE_ORDER.length);
  });

  it("débloque le foulard en wax en terminant le premier chapitre", () => {
    const first = (CURRICULUM[PHASE_ORDER[0]].chapters as Chapter[])[0];
    const a = achievements(doneMap(first.exercises.map((e) => e.id)));
    expect(a.chapters).toBe(1);
    expect(isUnlocked(outfit("foulard"), a)).toBe(true);
    expect(unlockProgress(outfit("cape"), a)).toBeCloseTo(first.exercises.length / 25);
  });

  it("garde le bleu exact de Kya, et calcule les nuances des autres couleurs", () => {
    expect(lookPalette("bleu", false).body).toBe("#014F86");
    expect(lookPalette("bleu", false).accent).toBe("#7CC4F2");
    const p = lookPalette("#2a9d8f", false);
    expect(p.body).toBe("#2A9D8F");
    expect(p.bodyShade).toBe(mix("#2A9D8F", "#000000", 0.26));
    expect(lookPalette("inconnue", true).body).toBe("#5AA8E0");
  });

  it("valide un look reçu (préférence synchronisée)", () => {
    expect(isLook(DEFAULT_LOOK)).toBe(true);
    expect(isLook({ color: "#ABCDEF", outfit: "cape" })).toBe(true);
    expect(isLook({ color: "rouge", outfit: "cape" })).toBe(false);
    expect(isLook({ color: "#ABC", outfit: "cape" })).toBe(false);
    expect(isLook({ color: "bleu", outfit: "chapeau" })).toBe(false);
    expect(isLook({ color: "bleu", outfit: "aucune", $set: 1 })).toBe(false);
  });
});

describe("ma palette (sélecteur de couleur)", () => {
  it("range la couleur en tête, une seule fois, en majuscules, sans dépasser la limite", () => {
    expect(withSwatch([], "#a552cc")).toEqual(["#A552CC"]);
    expect(withSwatch(["#111111", "#A552CC"], "#a552cc")).toEqual(["#A552CC", "#111111"]);
    const full = Array.from({ length: MAX_SWATCHES }, (_, i) => `#00000${i}`);
    const next = withSwatch(full, "#FFFFFF");
    expect(next).toHaveLength(MAX_SWATCHES);
    expect(next[0]).toBe("#FFFFFF");
    expect(next).not.toContain(full[MAX_SWATCHES - 1]);
  });
  it("valide ce qui vient du compte", () => {
    expect(isSwatches([])).toBe(true);
    expect(isSwatches(["#A552CC", "#2a9d8f"])).toBe(true);
    expect(isSwatches(["rouge"])).toBe(false);
    expect(isSwatches("#A552CC")).toBe(false);
    expect(isSwatches(Array.from({ length: MAX_SWATCHES + 1 }, () => "#000000"))).toBe(false);
  });
});
