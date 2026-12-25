import { readdirSync, readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { DOWNLOAD_MB, RAM, toBytes, wakeUp } from "@/lib/linux/machine";

const dir = "public/atelier-linux/";

describe("le vrai Linux de l'atelier libre", () => {
  it("envoie les accents en octets", () => {
    expect(toBytes("é\n")).toBe("\u00c3\u00a9\n");
    expect(wakeUp(1798000000.7, 24, 90)).toContain("date -s @1798000000 ");
  });
  it("le poids annoncé à l'élève est le vrai", () => {
    const mb = ["etat.bin.gz", "libv86.mjs", "v86.wasm"].reduce((n, f) => n + statSync(dir + f).size, 0) / 1e6;
    expect(Math.abs(mb - DOWNLOAD_MB)).toBeLessThan(1);
  });
  it("la photo va avec la mémoire demandée, et les licences sont là", () => {
    const state = gunzipSync(readFileSync(dir + "etat.bin.gz"));
    const info = state.readInt32LE(12);
    expect(state.subarray(16, 16 + info).toString()).toContain(String(RAM));
    expect(readdirSync(dir)).toContain("LICENCES.txt");
    expect(readFileSync("scripts/atelier-linux/photo.mjs", "utf8")).toContain("|| 192)");
  });
});
