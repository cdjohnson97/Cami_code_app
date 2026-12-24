import { describe, expect, it } from "vitest";
import { verifyNewCompletions } from "@/lib/cloud/verifyCompletions";
import { diagnose } from "@/lib/diagnostics";
import { findChapterEntry } from "@/lib/progress";
import { findProtectionMission, fromSaved, judgeProtection, MAX_PROTECTION, PROTECTION_CHAPTERS, PROTECTION_MISSIONS, protectionSolution, protectionStarter, toSaved, type CodeMission } from "@/lib/protection/course";
import { quizSolution } from "@/lib/quiz";
import { pathFor, routeForTarget, routeFromPath, titleFor } from "@/lib/routes";

const judge = (id: string, code: string) => judgeProtection(findProtectionMission(id)!, code);

describe("les missions Protection", () => {
  it.each(PROTECTION_MISSIONS.map((m) => [m.id, m] as const))("%s : le départ échoue, la solution réussit", (_id, m) => {
    expect(judgeProtection(m, protectionStarter(m)).ok).toBe(false);
    const v = judgeProtection(m, protectionSolution(m));
    expect(v.message).toBe(m.win);
    expect(v.ok).toBe(true);
    expect(protectionSolution(m).length).toBeLessThan(MAX_PROTECTION / 2);
    if (m.kind === "code") {
      expect(diagnose(m.solution, "python", m.given)).toBeNull();
      expect(v.tries.every((t) => t.ok)).toBe(true);
    } else expect(fromSaved(m, toSaved(m, quizSolution(m)))).toBe(quizSolution(m));
  });

  it("identifiants uniques, textes différents dans chaque question, et jamais « IA »", () => {
    expect(new Set(PROTECTION_MISSIONS.map((m) => m.id)).size).toBe(PROTECTION_MISSIONS.length);
    for (const c of PROTECTION_CHAPTERS) for (const m of c.missions) {
      expect(m.id.startsWith(`${c.id}-`)).toBe(true);
      if (m.kind !== "code") expect(new Set(m.items.map((i) => i.t)).size).toBe(m.items.length);
    }
    expect(JSON.stringify(PROTECTION_CHAPTERS)).not.toMatch(/\bIA\b/);
  });

  it("une adresse d'exemple n'appartient à personne", () => {
    for (const [, host] of JSON.stringify(PROTECTION_CHAPTERS).matchAll(/https?:\/\/([a-z0-9.@-]+)/g)) expect(host).toMatch(/\.(example|test)$/);
  });

  it("les bons conseils comptés dans les indices sont les bons", () => {
    const words: Record<string, number> = { trois: 3, quatre: 4, cinq: 5 };
    for (const m of PROTECTION_MISSIONS) if (m.kind === "pick") {
      const said = m.hints.join(" ").toLowerCase().match(/\b(trois|quatre|cinq)\b/);
      if (said) expect(m.items.filter((i) => i.ok).length, m.id).toBe(words[said[1]]);
    }
  });

  it("dit ce qui manque", () => {
    expect(judge("protection-1-4", "def compter(m):\n    return 1").message).toContain("compter_signes");
    expect(judge("protection-2-2", "def domaine(adresse):\n    print(adresse)").message).toContain("return");
    expect(judge("protection-5-3", 'def masquer(numero):\n    return "***" + numero[-2:]').message).toContain("ne donne pas encore");
    const err = judge("protection-1-5", "def alerte(message):\n    return compter(message)");
    expect(err.error?.line).toBe(2); // la ligne de l'élève, sans le code déjà prêt
    expect(judge("protection-1-4", "def compter_signes(message):\n    while True:\n        a = 1").ok).toBe(false);
  });

  it("refuse les réponses recopiées et les réparations à moitié", () => {
    const m = findProtectionMission("protection-3-3") as CodeMission;
    expect(judge(m.id, "def jours(signes, longueur):\n    if longueur == 8:\n        return 7\n    if longueur == 12:\n        return 110\n    return 50474").ok).toBe(false);
    expect(judge("protection-2-3", 'def est_officiel(domaine):\n    return domaine.endswith("banque-fleuve.example")').ok).toBe(false);
    expect(judge("protection-6-2", 'def ouvrir(essais, code):\n    if code in essais[:3]:\n        return "ouvert"\n    return "bloqué"').ok).toBe(false);
  });

  it("les chiffres annoncés sont justes", () => {
    const tries = judge("protection-3-3", (findProtectionMission("protection-3-3") as CodeMission).solution).tries.map((t) => Number(t.got));
    expect(tries[0]).toBe(7);
    expect(tries[2] / 365).toBeGreaterThan(100_000);
  });
});

it("la partie a ses adresses, et le serveur revérifie", () => {
  expect(pathFor(routeForTarget("protection-2"))).toBe("/protection/protection-2");
  expect(routeFromPath("/protection/protection-2")).toEqual({ view: "protection", partChapter: "protection-2" });
  expect(titleFor(routeForTarget("protection-2"))).toContain("Lire une adresse");
  expect(findChapterEntry("protection-2")?.phase.label).toBe("Partie 10");
  const code = { "protection-1-1": protectionSolution(findProtectionMission("protection-1-1")!), "protection-1-2": "Raccrocher." };
  expect(verifyNewCompletions({ completed: { "protection-1-1": true, "protection-1-2": true }, code }, {}).rejected).toEqual(["protection-1-2"]);
});
