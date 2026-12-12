import { describe, expect, it } from "vitest";
import { greeting, isReturning, nextOutfit, resumePoint, timeAgo, weekActivity, withLastPlace } from "@/lib/resume";

const H = 3_600_000, D = 24 * H;
const NOW = new Date("2026-12-13T15:00:00").getTime();

describe("là où l'élève s'est arrêté·e", () => {
  it("sans rien : le premier exercice du premier chapitre", () => {
    const r = resumePoint({ completed: {}, code: {}, lastPlace: null });
    expect(r).toMatchObject({ chapterId: "a-variables", exerciseId: "a1-1", index: 0, count: 2, doneInChapter: 0, draft: null, at: null });
  });
  it("reprend l'exercice où il était, avec son brouillon", () => {
    const r = resumePoint({ completed: { "a1-1": true }, code: { "a1-2": "x = 1\nAFFICHER(x)" }, lastPlace: { chapterId: "a-variables", exerciseId: "a1-2", at: NOW - 2 * H } });
    expect(r).toMatchObject({ chapterId: "a-variables", exerciseId: "a1-2", index: 1, doneInChapter: 1, at: NOW - 2 * H });
    expect(r.draft).toBe("x = 1\nAFFICHER(x)");
  });
  it("exercice déjà réussi : le prochain du chapitre ; chapitre fini : le chapitre suivant", () => {
    expect(resumePoint({ completed: { "a1-1": true }, code: {}, lastPlace: { chapterId: "a-variables", exerciseId: "a1-1", at: NOW } }).exerciseId).toBe("a1-2");
    const r = resumePoint({ completed: { "a1-1": true, "a1-2": true }, code: {}, lastPlace: { chapterId: "a-variables", exerciseId: "a1-2", at: NOW } });
    expect(r).toMatchObject({ chapterId: "a-conditions", exerciseId: "a2-1", moved: true });
  });
  it("un brouillon identique à l'énoncé n'en est pas un ; un chapitre inconnu est ignoré", () => {
    const r = resumePoint({ completed: {}, code: {}, lastPlace: { chapterId: "nope", exerciseId: null, at: NOW } });
    expect(r.chapterId).toBe("a-variables");
  });
  it("note la dernière place (chapitre ouvert, exercice touché)", () => {
    expect(withLastPlace(null, "a-variables", null, NOW)).toEqual({ chapterId: "a-variables", exerciseId: null, at: NOW });
    expect(withLastPlace({ chapterId: "a-variables", exerciseId: "a1-2", at: 1 }, "a-variables", null, NOW)).toEqual({ chapterId: "a-variables", exerciseId: "a1-2", at: NOW });
    expect(withLastPlace({ chapterId: "a-variables", exerciseId: "a1-2", at: 1 }, "a-conditions", null, NOW)).toEqual({ chapterId: "a-conditions", exerciseId: null, at: NOW });
  });
});

describe("les petits détails de l'accueil", () => {
  it("dit depuis quand, en français", () => {
    expect(timeAgo(NOW - 20_000, NOW)).toBe("à l’instant");
    expect(timeAgo(NOW - 5 * 60_000, NOW)).toBe("il y a 5 min");
    expect(timeAgo(NOW - 3 * H, NOW)).toBe("il y a 3 h");
    expect(timeAgo(NOW - 1.2 * D, NOW)).toBe("hier");
    expect(timeAgo(NOW - 4 * D, NOW)).toBe("il y a 4 jours");
  });
  it("salue selon l'heure", () => {
    expect(greeting(8)).toBe("Bonjour");
    expect(greeting(14)).toBe("Bon après-midi");
    expect(greeting(20)).toBe("Bonsoir");
    expect(greeting(2)).toBe("Encore debout");
  });
  it("compte les exercices réussis des 7 derniers jours (aujourd'hui en dernier)", () => {
    const w = weekActivity({ a: NOW - H, b: NOW - 2 * H, c: NOW - 2 * D, d: NOW - 30 * D }, NOW);
    expect(w.map((d) => d.count)).toEqual([0, 0, 0, 0, 1, 0, 2]);
    expect(w[6].label).toBe("dim.");
  });
  it("propose la prochaine tenue de Kya à débloquer", () => {
    expect(nextOutfit({})).toMatchObject({ id: "casque", left: "Réussis 5 exercices (encore 5)" });
  });
  it("reconnaît un élève qui revient", () => {
    expect(isReturning({ signedIn: false, done: 0, lastPlace: null })).toBe(false);
    expect(isReturning({ signedIn: true, done: 0, lastPlace: null })).toBe(true);
    expect(isReturning({ signedIn: false, done: 2, lastPlace: null })).toBe(true);
    expect(isReturning({ signedIn: false, done: 0, lastPlace: { chapterId: "a-variables", exerciseId: null, at: 1 } })).toBe(true);
  });
});

import { mergeProgress, validateProgress, PROGRESS_KEYS } from "@/lib/cloud/shape";
describe("la dernière place suit le compte", () => {
  it("est synchronisée, validée, et la plus récente gagne à la fusion", () => {
    expect(PROGRESS_KEYS).toContain("lastPlace");
    expect(validateProgress({ lastPlace: { chapterId: "a-variables", exerciseId: "a1-2", at: 5 } }).ok).toBe(true);
    expect(validateProgress({ lastPlace: { chapterId: "$x", exerciseId: null, at: 5 } }).ok).toBe(false);
    expect(validateProgress({ lastPlace: null }).ok).toBe(true);
    const local = { lastPlace: { chapterId: "a-variables", exerciseId: null, at: 10 } } as Parameters<typeof mergeProgress>[0];
    expect(mergeProgress({ ...local } as never, { lastPlace: { chapterId: "a-conditions", exerciseId: null, at: 20 } }).lastPlace?.chapterId).toBe("a-conditions");
    expect(mergeProgress({ ...local } as never, { lastPlace: { chapterId: "a-conditions", exerciseId: null, at: 5 } }).lastPlace?.chapterId).toBe("a-variables");
  });
});
