import { beforeEach, describe, expect, it } from "vitest";
import { chapterJustFinished, flatChapters, isLastChapterOfPhase } from "@/lib/progress";
import { useAppStore } from "@/store/useAppStore";

// Un chapitre avec au moins deux exercices (le bug : réussir le premier fêtait tout le chapitre).
const multi = flatChapters().find((x) => x.chapter.exercises.length >= 2)!;
const ids = multi.chapter.exercises.map((e) => e.id);
const done = (list: string[]) => Object.fromEntries(list.map((id) => [id, true]));

describe("chapterJustFinished (logique pure)", () => {
  it("existe un chapitre à plusieurs exercices pour ces tests", () => {
    expect(multi).toBeDefined();
    expect(ids.length).toBeGreaterThanOrEqual(2);
  });

  it("faux tant qu'il reste des exercices dans le chapitre", () => {
    expect(chapterJustFinished(multi.chapter.id, {}, done([ids[0]]))).toBe(false);
    expect(chapterJustFinished(multi.chapter.id, done([ids[0]]), done(ids.slice(0, -1)))).toBe(false);
  });

  it("vrai quand le dernier exercice manquant est réussi, quel que soit l'ordre", () => {
    expect(chapterJustFinished(multi.chapter.id, done(ids.slice(0, -1)), done(ids))).toBe(true);
    expect(chapterJustFinished(multi.chapter.id, done(ids.slice(1)), done(ids))).toBe(true);
  });

  it("faux si le chapitre était déjà terminé avant, ou inconnu", () => {
    expect(chapterJustFinished(multi.chapter.id, done(ids), done(ids))).toBe(false);
    expect(chapterJustFinished("chapitre-inexistant", {}, done(ids))).toBe(false);
  });
});

describe("completeExercise (store)", () => {
  beforeEach(() => {
    useAppStore.setState({ completed: {}, passAttempts: {}, earnedBadges: {}, lastEarnedBadges: [], lastChapterCelebration: null });
  });

  it("ne fête pas le chapitre quand il reste des exercices, mais donne les badges", () => {
    useAppStore.getState().completeExercise(ids[0], multi.chapter.id);
    const s = useAppStore.getState();
    expect(s.completed[ids[0]]).toBe(true);
    expect(s.lastChapterCelebration).toBeNull();
    // Premier exercice réussi : le badge « premier pas » reste accordé.
    expect(s.lastEarnedBadges.length).toBeGreaterThan(0);
  });

  it("fête le chapitre quand son dernier exercice est réussi", () => {
    useAppStore.setState({ completed: done(ids.slice(0, -1)) });
    useAppStore.getState().completeExercise(ids[ids.length - 1], multi.chapter.id);
    expect(useAppStore.getState().lastChapterCelebration).toMatchObject({ chapterId: multi.chapter.id });
  });

  it("ne fête pas une seconde fois un exercice déjà réussi", () => {
    useAppStore.setState({ completed: done(ids) });
    useAppStore.getState().completeExercise(ids[0], multi.chapter.id);
    expect(useAppStore.getState().lastChapterCelebration).toBeNull();
  });

  it("fête encore la fin d'une partie (dernier chapitre de la partie)", () => {
    const last = flatChapters().find((x) => isLastChapterOfPhase(x.phase, x.chapter))!;
    const lastIds = last.chapter.exercises.map((e) => e.id);
    useAppStore.setState({ completed: done(lastIds.slice(0, -1)) });
    useAppStore.getState().completeExercise(lastIds[lastIds.length - 1], last.chapter.id);
    expect(useAppStore.getState().lastChapterCelebration).toMatchObject({ chapterId: last.chapter.id });
  });

  it("fête la fin du parcours (tous les exercices réussis)", () => {
    const all = flatChapters().flatMap((x) => x.chapter.exercises.map((e) => e.id));
    const finalEntry = flatChapters()[flatChapters().length - 1];
    const finalIds = finalEntry.chapter.exercises.map((e) => e.id);
    const lastId = finalIds[finalIds.length - 1];
    useAppStore.setState({ completed: done(all.filter((id) => id !== lastId)) });
    useAppStore.getState().completeExercise(lastId, finalEntry.chapter.id);
    expect(useAppStore.getState().lastChapterCelebration).toMatchObject({ chapterId: finalEntry.chapter.id });
  });
});
