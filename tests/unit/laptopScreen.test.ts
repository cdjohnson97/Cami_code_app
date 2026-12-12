import { describe, expect, it } from "vitest";
import { LAPTOP_CODE, LOOP_MS, screenAt } from "@/lib/laptopScreen";

const full = LAPTOP_CODE.join("\n");

describe("l'écran de l'ordinateur de Mishka", () => {
  it("parle de Kya, en vrai Python", () => {
    expect(full).toContain("class Kya");
    expect(full).toContain("def apprendre");
  });

  it("reste lisible sur un petit écran", () => {
    for (const line of LAPTOP_CODE) expect(line.length).toBeLessThanOrEqual(34);
    expect(LAPTOP_CODE.length).toBeLessThanOrEqual(12);
  });

  it("commence vide, puis tape tout le programme", () => {
    expect(screenAt(0).lines.join("")).toBe("");
    const typed = screenAt(LOOP_MS - 1500);
    expect(typed.lines.join("\n")).toBe(full);
  });

  it("tape environ 14 caractères par seconde", () => {
    const chars = screenAt(1000).lines.join("\n").length;
    expect(chars).toBeGreaterThanOrEqual(12);
    expect(chars).toBeLessThanOrEqual(16);
  });

  it("place le curseur au bout du texte tapé", () => {
    const s = screenAt(2000);
    const last = s.lines[s.lines.length - 1];
    expect(s.cursor).toEqual({ line: s.lines.length - 1, col: last.length });
  });

  it("recommence en boucle", () => {
    expect(screenAt(3210 + LOOP_MS)).toEqual(screenAt(3210));
  });
});
