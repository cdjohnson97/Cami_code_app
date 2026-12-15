import { describe, expect, it } from "vitest";
import { prochainsRappels } from "@/lib/rappels";

// Les rappels du logiciel PC : demain à 18 h, puis 3 jours après la dernière visite (heure locale).
const at = (j: number, h: number, m = 0) => new Date(2026, 11, j, h, m).getTime();
const base = { lastVisitDay: "2026-12-15", streak: 0, prenom: "Grâce", gender: "f" as const };

describe("rappels", () => {
  it("rien tant qu'on n'est jamais venu", () => {
    expect(prochainsRappels({ ...base, lastVisitDay: null }, at(15, 10))).toEqual([]);
  });
  it("demain 18 h puis J+3 18 h, avec le délai en ms", () => {
    const r = prochainsRappels(base, at(15, 10));
    expect(r.map((x) => x.id)).toEqual([1, 2]);
    expect(r[0].dans).toBe(at(16, 18) - at(15, 10));
    expect(r[1].dans).toBe(at(18, 18) - at(15, 10));
  });
  it("la série est rappelée, au singulier comme au pluriel", () => {
    expect(prochainsRappels({ ...base, streak: 5 }, at(15, 10))[0].texte).toContain("5 jours");
    expect(prochainsRappels({ ...base, streak: 1 }, at(15, 10))[0].texte).toContain("1 jour ");
  });
  it("les textes suivent l'accord choisi", () => {
    expect(prochainsRappels({ ...base, gender: "f" }, at(15, 10))[1].texte).toContain("prête");
    expect(prochainsRappels({ ...base, gender: "m" }, at(15, 10))[1].texte).toContain("prêt ");
    expect(prochainsRappels({ ...base, gender: null }, at(15, 10))[1].texte).toContain("prêt·e");
  });
  it("un rappel déjà passé n'est pas programmé", () => {
    const r = prochainsRappels({ ...base, lastVisitDay: "2026-12-12" }, at(15, 19));
    expect(r).toEqual([]);
    expect(prochainsRappels(base, at(16, 19)).map((x) => x.id)).toEqual([2]);
  });
});
