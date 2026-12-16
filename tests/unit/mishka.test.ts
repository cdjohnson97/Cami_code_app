import { describe, expect, it } from "vitest";
import { DEFAULT_MISHKA_LOOK, isMishkaLook, MISHKA_ACCESSORIES, MISHKA_OUTFITS, resolveOutfit } from "@/lib/mishka";
import { achievements, isUnlocked, unlockHint } from "@/lib/kyaUnlocks";

describe("la garde-robe de Mishka", () => {
  it("offre les quatre tenues, le rien et la casquette ; débloque le reste aux paliers de Kya", () => {
    const a = achievements({});
    expect(MISHKA_OUTFITS.filter((o) => isUnlocked(o, a)).map((o) => o.id)).toEqual(["sweat", "pull", "motifs", "bleu"]);
    expect(MISHKA_ACCESSORIES.filter((o) => isUnlocked(o, a)).map((o) => o.id)).toEqual(["aucun", "casquette"]);
    expect(MISHKA_ACCESSORIES.map((o) => o.unlock)).toEqual([
      null,
      null,
      { kind: "exercises", n: 5 },
      { kind: "chapters", n: 1 },
      { kind: "exercises", n: 25 },
      { kind: "part" },
      { kind: "all" },
    ]);
  });

  it("donne un indice pour un accessoire verrouillé", () => {
    const foulard = MISHKA_ACCESSORIES.find((o) => o.id === "foulard")!;
    expect(unlockHint(foulard, achievements({}))).toBe("Réussis 5 exercices (encore 5)");
  });

  it("valide un look", () => {
    expect(isMishkaLook(DEFAULT_MISHKA_LOOK)).toBe(true);
    expect(DEFAULT_MISHKA_LOOK).toEqual({ outfit: "sweat", accessory: "aucun" });
    expect(isMishkaLook({ outfit: "pull", accessory: "dore" })).toBe(true);
    expect(isMishkaLook({ outfit: "pagne", accessory: "aucun" })).toBe(false);
    expect(isMishkaLook({ outfit: "sweat", accessory: "chapeau" })).toBe(false);
    expect(isMishkaLook({ outfit: "sweat", accessory: "aucun", x: 1 })).toBe(false);
    expect(isMishkaLook(null)).toBe(false);
  });

  it("retombe sur le sweat si la tenue n'a pas de fichier", () => {
    expect(resolveOutfit({ outfit: "pull", accessory: "aucun" }, ["sweat"])).toBe("sweat");
    expect(resolveOutfit({ outfit: "pull", accessory: "aucun" }, ["sweat", "pull"])).toBe("pull");
  });

  it("donne à chaque élément un nom, un emoji et une réplique de Mishka", () => {
    for (const o of [...MISHKA_OUTFITS, ...MISHKA_ACCESSORIES]) {
      expect(o.name.length).toBeGreaterThan(0);
      expect(o.emoji.length).toBeGreaterThan(0);
      expect(o.line.length).toBeGreaterThan(0);
    }
  });
});
