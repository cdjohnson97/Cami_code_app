import { describe, expect, it } from "vitest";
import { cleanExerciseIds, devoirExercises, devoirRow, devoirWhen, MAX_DEVOIR_EXERCISES } from "@/lib/devoirs";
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
      usedSolution: { [b]: true },
      usedPaste: { [c]: true },
    };
    const row = devoirRow(p, [a, b, c], due);
    expect(row.cells).toEqual([
      { exerciseId: a, status: "passed", late: false, help: null, early: false },
      { exerciseId: b, status: "passed", late: true, help: "solution", early: false },
      { exerciseId: c, status: "started", late: false, help: "paste", early: false },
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

  it("examen : en retard à la minute près après l'heure de fin, et réussi avant le début signalé", () => {
    const start = new Date(2026, 11, 10, 8, 0).getTime();
    const end = new Date(2026, 11, 10, 10, 0).getTime();
    const p = {
      completed: { [a]: true, [b]: true, [c]: true },
      completedAt: { [a]: start + 30 * 60_000, [b]: end + 60_000, [c]: start - 86_400_000 },
    };
    const row = devoirRow(p, [a, b, c], due, { startAt: start, endAt: end });
    expect(row.cells.map((x) => [x.late, x.early])).toEqual([[false, false], [true, false], [false, true]]);
  });

  it("dit quand se passe un devoir ou un examen", () => {
    const start = new Date(2026, 11, 10, 8, 0);
    const end = new Date(2026, 11, 10, 10, 30);
    const exam = { dueDate: end.toISOString(), startAt: start.toISOString(), endAt: end.toISOString() };
    expect(devoirWhen(exam, start.getTime() - 3_600_000)).toMatchObject({ phase: "upcoming", text: "Examen le 10 déc., de 8 h à 10 h 30" });
    expect(devoirWhen(exam, start.getTime() + 60_000)).toMatchObject({ phase: "open", text: "Examen en cours, jusqu’à 10 h 30" });
    expect(devoirWhen(exam, end.getTime() + 60_000)).toMatchObject({ phase: "closed", text: "Examen terminé (10 déc., 10 h 30)" });
    const d = { dueDate: new Date(2026, 11, 10).toISOString() };
    expect(devoirWhen(d, new Date(2026, 11, 10, 20).getTime())).toMatchObject({ phase: "open", text: "Pour le 10 déc." });
    expect(devoirWhen(d, new Date(2026, 11, 11, 9).getTime())).toMatchObject({ phase: "closed", text: "Terminé le 10 déc." });
    expect(devoirWhen({ dueDate: null }, 0)).toMatchObject({ phase: "open", text: "Sans date limite" });
  });

  it("un exercice de prof (custom:…) : accepté dans un devoir, suivi depuis le travail rendu", () => {
    const x = "custom:" + "a".repeat(24);
    const y = "custom:" + "b".repeat(24);
    expect(cleanExerciseIds([a, x])).toEqual([a, x]);
    expect(cleanExerciseIds(["custom:pas-un-id"])).toBeNull();
    const row = devoirRow({}, [x, y], due, {}, { [x]: { passed: true, passedAt: due + 3 * 86_400_000, started: true, pasted: true } });
    expect(row.cells[0]).toMatchObject({ status: "passed", late: true, help: "paste" });
    expect(row.cells[1]).toMatchObject({ status: "todo", help: null });
    expect(devoirRow({}, [y], null, {}, { [y]: { passed: false, passedAt: null, started: true, pasted: false } }).cells[0].status).toBe("started");
  });
});

