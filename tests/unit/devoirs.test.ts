import { describe, expect, it } from "vitest";
import { cleanExerciseIds, devoirExercises, devoirRow, MAX_DEVOIR_EXERCISES } from "@/lib/devoirs";
import { flatChapters } from "@/lib/progress";

const exs = flatChapters()[0].chapter.exercises;
const [a, b, c] = exs.map((e) => e.id);
const due = new Date(2026, 11, 10).getTime();

describe("les devoirs riches", () => {
  it("un ancien devoir (un seul exercice) devient un devoir à un exercice", () => {
    expect(devoirExercises({ exerciseId: a })).toEqual([a]);
    expect(devoirExercises({ exerciseId: a, exerciseIds: [b, c] })).toEqual([b, c]);
  });

  it("valide la liste d'exercices : connus, sans doublon, 1 à 20", () => {
    expect(cleanExerciseIds([a, b, a])).toEqual([a, b]);
    expect(cleanExerciseIds([])).toBeNull();
    expect(cleanExerciseIds([a, "inconnu"])).toBeNull();
    expect(cleanExerciseIds("a")).toBeNull();
    expect(MAX_DEVOIR_EXERCISES).toBe(20);
    expect(cleanExerciseIds(Array(21).fill(0).map((_, i) => exs[i % exs.length].id + (i >= exs.length ? "x" : "")))).toBeNull();
  });

  it("réussi, essayé, pas fait, et réussi en retard", () => {
    const p = {
      completed: { [a]: true, [b]: true },
      completedAt: { [a]: due - 1000, [b]: due + 2 * 86_400_000 },
      code: { [c]: "mon essai" },
    };
    const row = devoirRow(p, [a, b, c], due);
    expect(row.cells).toEqual([
      { exerciseId: a, status: "passed", late: false },
      { exerciseId: b, status: "passed", late: true },
      { exerciseId: c, status: "started", late: false },
    ]);
    expect(row).toMatchObject({ passed: 2, total: 3, state: "in_progress" });
  });

  it("le jour de la date limite compte encore à l'heure ; fini = tout réussi ; rien = pas commencé", () => {
    const p = { completed: { [a]: true }, completedAt: { [a]: due + 20 * 3_600_000 } };
    expect(devoirRow(p, [a], due).cells[0].late).toBe(false);
    expect(devoirRow(p, [a], due).state).toBe("done");
    expect(devoirRow({}, [a, b], due).state).toBe("todo");
    expect(devoirRow({ code: { [a]: exs[0].starter } }, [a], null).state).toBe("todo");
  });
});
