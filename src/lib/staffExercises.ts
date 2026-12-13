import { flatChapters } from "./progress";

// Where an exercise lives in the course (for homework: its title and the chapter to open).

export type ExerciseEntry = { exerciseTitle: string; chapterId: string; chapterTitle: string };

let index: Map<string, ExerciseEntry> | null = null;

export function findExerciseEntry(exerciseId: string): ExerciseEntry | undefined {
  if (!index) {
    index = new Map();
    for (const { chapter } of flatChapters()) {
      for (const ex of chapter.exercises) index.set(ex.id, { exerciseTitle: ex.title, chapterId: chapter.id, chapterTitle: chapter.title });
    }
  }
  return index.get(exerciseId);
}
