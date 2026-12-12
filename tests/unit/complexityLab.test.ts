import { describe, expect, it } from "vitest";
import { compterEtapes, devinerComplexite, dureeLisible, mesurer } from "@/lib/complexityLab";

const NS = [4, 8, 16, 32, 64];
const lineaire = (n: number) => `s = 0\nPOUR i DE 1 A ${n}\n  s = s + i\nFINPOUR\nAFFICHER(s)`;
const double = (n: number) => `c = 0\nPOUR i DE 1 A ${n}\n  POUR j DE 1 A ${n}\n    c = c + 1\n  FINPOUR\nFINPOUR`;
const moitie = (n: number) => `x = ${n}\nk = 0\nTANT QUE x > 1\n  x = x // 2\n  k = k + 1\nFINTANTQUE`;
const constant = (n: number) => `s = ${n} * (${n} + 1) // 2\nAFFICHER(s)`;

describe("compterEtapes", () => {
  it("compte les instructions exécutées", () => {
    const a = compterEtapes(lineaire(10), "pseudo");
    const b = compterEtapes(lineaire(20), "pseudo");
    expect("etapes" in a && "etapes" in b).toBe(true);
    if ("etapes" in a && "etapes" in b) expect(b.etapes - a.etapes).toBe(a.etapes - compterEtapesOk(lineaire(0)));
  });
  it("arrête une boucle infinie avec un message lisible", () => {
    const r = compterEtapes("x = 1\nTANT QUE VRAI\n  x = x + 1\nFINTANTQUE", "pseudo");
    expect("erreur" in r && r.erreur).toMatch(/trop/i);
  });
  it("donne la ligne d'une erreur", () => {
    const r = compterEtapes("x = 1\nAFFICHER(y)", "pseudo");
    expect("erreur" in r && r.ligne).toBe(2);
  });
  it("marche en Python", () => {
    const r = compterEtapes("s = 0\nfor i in range(5):\n    s = s + i\nprint(s)", "python");
    expect("etapes" in r && r.etapes).toBeGreaterThan(5);
  });
});

function compterEtapesOk(code: string): number {
  const r = compterEtapes(code, "pseudo");
  if (!("etapes" in r)) throw new Error(r.erreur);
  return r.etapes;
}

describe("devinerComplexite", () => {
  it("reconnaît chaque classe à partir des étapes mesurées", () => {
    expect(devinerComplexite(mesurer(constant, "pseudo", NS))).toBe("O(1)");
    expect(devinerComplexite(mesurer(lineaire, "pseudo", NS))).toBe("O(n)");
    expect(devinerComplexite(mesurer(double, "pseudo", NS))).toBe("O(n²)");
    expect(devinerComplexite(mesurer(moitie, "pseudo", [16, 256, 4096, 65536, 1048576]))).toBe("O(log n)");
  });
  it("reconnaît O(n log n) et O(2ⁿ) sur des points exacts", () => {
    expect(devinerComplexite([8, 16, 32, 64].map((n) => ({ n, etapes: n * Math.log2(n) * 3 + 2 })))).toBe("O(n log n)");
    expect(devinerComplexite([4, 6, 8, 10].map((n) => ({ n, etapes: 2 ** n + 1 })))).toBe("O(2ⁿ)");
  });
  it("mesurer saute une taille en erreur", () => {
    const pts = mesurer((n) => (n === 8 ? "AFFICHER(y)" : lineaire(n)), "pseudo", NS);
    expect(pts.map((p) => p.n)).toEqual([4, 16, 32, 64]);
  });
});

describe("dureeLisible (1 µs par étape)", () => {
  it("écrit des durées humaines", () => {
    expect(dureeLisible(1)).toBe("1 µs");
    expect(dureeLisible(2500)).toBe("2,5 ms");
    expect(dureeLisible(3_000_000)).toBe("3 s");
    expect(dureeLisible(1e12)).toBe("11,6 jours");
    expect(dureeLisible(1e15)).toBe("31,7 ans");
    expect(dureeLisible(2 ** 1000)).toMatch(/^\d(,\d)? × 10[⁰¹²³⁴⁵⁶⁷⁸⁹]+ ans$/);
  });
});
