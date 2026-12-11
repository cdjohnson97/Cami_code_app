import { describe, expect, it } from "vitest";
import { MIN_GAP_MS, nextVisit, type VisitInput } from "@/lib/mishkaVisits";

const low = () => 0; // the luckiest draw
const high = () => 0.99; // the unluckiest
const input = (over: Partial<VisitInput> = {}): VisitInput => ({
  event: "page",
  view: "glossary",
  now: 1_000_000,
  lastVisit: null,
  editing: false,
  blocked: false,
  burst: 1,
  ...over,
});

describe("quand Mishka passe", () => {
  it("vient travailler sur une page, une fois sur quatre", () => {
    expect(nextVisit(input(), low)).toBe("work");
    expect(nextVisit(input(), () => 0.24)).toBe("work");
    expect(nextVisit(input(), () => 0.25)).toBe(null);
  });

  it("ne vient pas travailler dans un chapitre", () => {
    expect(nextVisit(input({ view: "chapter" }), low)).toBe(null);
  });

  it("félicite une réussite sur trois", () => {
    expect(nextVisit(input({ event: "exerciseDone", view: "chapter" }), low)).toBe("congrats");
    expect(nextVisit(input({ event: "exerciseDone", view: "chapter" }), () => 0.34)).toBe(null);
  });

  it("ne félicite pas une rafale de réussites (fusion du compte)", () => {
    expect(nextVisit(input({ event: "exerciseDone", burst: 20 }), low)).toBe(null);
    expect(nextVisit(input({ event: "exerciseDone", burst: 2 }), low)).toBe(null);
  });

  it("vient toujours pour un chapitre terminé, même juste après une visite", () => {
    expect(nextVisit(input({ event: "chapterDone", view: "chapter", lastVisit: 999_000 }), high)).toBe("chapterDone");
  });

  it("discute avec Kya sur l'accueil, une fois sur deux", () => {
    expect(nextVisit(input({ event: "homeIdle", view: "home" }), () => 0.49)).toBe("withKya");
    expect(nextVisit(input({ event: "homeIdle", view: "home" }), () => 0.5)).toBe(null);
    expect(nextVisit(input({ event: "homeIdle", view: "stats" }), low)).toBe(null);
  });

  it("attend au moins une minute entre deux visites", () => {
    expect(nextVisit(input({ lastVisit: 1_000_000 - MIN_GAP_MS + 1 }), low)).toBe(null);
    expect(nextVisit(input({ lastVisit: 1_000_000 - MIN_GAP_MS }), low)).toBe("work");
    expect(MIN_GAP_MS).toBe(60_000);
  });

  it("ne dérange jamais pendant la frappe, ni quand c'est bloqué, ni dans l'histoire", () => {
    for (const event of ["page", "exerciseDone", "chapterDone", "homeIdle"] as const) {
      expect(nextVisit(input({ event, view: "home", editing: true }), low)).toBe(null);
      expect(nextVisit(input({ event, view: "home", blocked: true }), low)).toBe(null);
      expect(nextVisit(input({ event, view: "kya" }), low)).toBe(null);
    }
  });
});
