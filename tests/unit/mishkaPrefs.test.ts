import { describe, expect, it } from "vitest";
import { PREFERENCE_KEYS, validatePreferences } from "@/lib/cloud/shape";

describe("les préférences de Mishka", () => {
  it("suivent le compte", () => {
    expect(PREFERENCE_KEYS).toContain("mishkaOn");
    expect(PREFERENCE_KEYS).toContain("mishkaLook");
  });

  it("acceptent un interrupteur et un look valides", () => {
    expect(validatePreferences({ mishkaOn: false, mishkaLook: { outfit: "pull", accessory: "bonnet" } }).ok).toBe(true);
  });

  it("refusent un interrupteur qui n'est pas un booléen", () => {
    expect(validatePreferences({ mishkaOn: "oui" }).ok).toBe(false);
  });

  it("refusent une tenue inconnue (venue d'un autre appareil)", () => {
    expect(validatePreferences({ mishkaLook: { outfit: "pagne", accessory: "aucun" } }).ok).toBe(false);
  });
});
