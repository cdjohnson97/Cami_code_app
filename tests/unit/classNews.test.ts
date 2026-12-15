import { describe, expect, it } from "vitest";
import { cleanMessage, newsCount, unseen } from "@/lib/classNews";

describe("nouveautés de la classe", () => {
  const t = (iso: string) => new Date(iso);
  it("ne garde que ce qui est arrivé après la dernière visite (tout, la première fois)", () => {
    const items = [{ id: "a", createdAt: t("2026-12-10") }, { id: "b", createdAt: t("2026-12-14") }];
    expect(unseen(items, undefined).map((x) => x.id)).toEqual(["a", "b"]);
    expect(unseen(items, t("2026-12-12")).map((x) => x.id)).toEqual(["b"]);
    expect(unseen(items, t("2026-12-15"))).toEqual([]);
  });
  it("compte le total pour le badge de notification", () => {
    expect(newsCount({ devoirs: 2, annonces: 1, badges: 0, messages: 4 })).toBe(7);
  });
  it("un message : 1 à 1000 caractères, espaces retirés", () => {
    expect(cleanMessage("  Bonjour  ")).toBe("Bonjour");
    expect(cleanMessage("   ")).toBeNull();
    expect(cleanMessage("x".repeat(1001))).toBeNull();
    expect(cleanMessage(42)).toBeNull();
  });
});
