import { describe, expect, it } from "vitest";
import { CURRICULUM, PHASE_ORDER } from "@/lib/curriculum";
import { verifyNewCompletions } from "@/lib/cloud/verifyCompletions";

const ex = CURRICULUM[PHASE_ORDER[0]].chapters[0].exercises[0];
const py = CURRICULUM.python?.chapters?.[0]?.exercises?.[0] ?? CURRICULUM[PHASE_ORDER[1]].chapters[0].exercises[0];

describe("le serveur revérifie chaque nouvelle réussite", () => {
  it("accepte une réussite dont le code passe le correcteur du cours", () => {
    const r = verifyNewCompletions({ completed: { [ex.id]: true }, code: { [ex.id]: ex.solution }, completedAt: { [ex.id]: 5 } }, {});
    expect(r.rejected).toEqual([]);
    expect(r.progress.completed).toEqual({ [ex.id]: true });
    expect(r.progress.completedAt).toEqual({ [ex.id]: 5 });
  });

  it("refuse une réussite sans code, avec l'énoncé de départ ou d'un exercice inconnu", () => {
    const r = verifyNewCompletions(
      { completed: { [ex.id]: true, [py.id]: true, "pas-un-exercice": true }, code: { [py.id]: py.starter }, completedAt: { [ex.id]: 1, [py.id]: 2 }, passAttempts: { [ex.id]: 0 } },
      {},
    );
    expect(r.rejected.sort()).toEqual([ex.id, py.id, "pas-un-exercice"].sort());
    expect(r.progress.completed).toEqual({});
    expect(r.progress.completedAt).toEqual({});
    expect(r.progress.passAttempts).toEqual({});
  });

  it("ne revérifie pas une réussite déjà enregistrée sur le compte", () => {
    const r = verifyNewCompletions({ completed: { [ex.id]: true } }, { [ex.id]: true });
    expect(r.rejected).toEqual([]);
    expect(r.progress.completed).toEqual({ [ex.id]: true });
  });

  it("utilise le code déjà enregistré quand la requête n'en envoie pas", () => {
    const r = verifyNewCompletions({ completed: { [ex.id]: true } }, {}, { [ex.id]: ex.solution });
    expect(r.rejected).toEqual([]);
  });

  it("laisse passer une mise à jour sans réussites", () => {
    const r = verifyNewCompletions({ code: { [ex.id]: "x" } }, {});
    expect(r).toEqual({ progress: { code: { [ex.id]: "x" } }, rejected: [] });
  });
});
