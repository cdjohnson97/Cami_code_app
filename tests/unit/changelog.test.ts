import { describe, expect, it } from "vitest";
import { APP_RELEASE, RELEASES, newReleasesSince, compareVersions, releasesToShow } from "@/lib/changelog";

describe("les notes de version", () => {
  it("sont rangées de la plus récente à la plus ancienne, sans doublon", () => {
    for (let i = 1; i < RELEASES.length; i++) expect(compareVersions(RELEASES[i - 1].version, RELEASES[i].version)).toBeGreaterThan(0);
    expect(APP_RELEASE).toBe(RELEASES[0].version);
    for (const r of RELEASES) {
      expect(r.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(r.items.length).toBeGreaterThan(0);
    }
  });
  it("compare les versions comme des nombres", () => {
    expect(compareVersions("1.10.0", "1.9.3")).toBeGreaterThan(0);
    expect(compareVersions("1.2.0", "1.2.0")).toBe(0);
  });
  it("donne les nouveautés depuis la dernière version vue (3 au plus)", () => {
    expect(newReleasesSince(APP_RELEASE)).toEqual([]);
    expect(newReleasesSince(RELEASES[1].version).map((r) => r.version)).toEqual([RELEASES[0].version]);
    expect(newReleasesSince("0.0.1").length).toBeLessThanOrEqual(3);
  });
});

describe("la carte « Quoi de neuf » au lancement", () => {
  it("ne montre rien à un tout nouveau visiteur, la dernière version à un élève déjà venu", () => {
    expect(releasesToShow(null, false)).toEqual([]);
    expect(releasesToShow(null, true).map((r) => r.version)).toEqual([APP_RELEASE]);
  });
  it("montre ce qui est sorti depuis la dernière version vue, rien si elle est à jour", () => {
    expect(releasesToShow(APP_RELEASE, true)).toEqual([]);
    expect(releasesToShow(RELEASES[2].version, true).map((r) => r.version)).toEqual([RELEASES[0].version, RELEASES[1].version]);
  });
});
