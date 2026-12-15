import { describe, expect, it } from "vitest";
import { corsHeaders, APP_ORIGINS } from "@/lib/cors";

describe("CORS pour les applis", () => {
  it("les origines des applis sont autorisées, avec l'en-tête Authorization", () => {
    expect(APP_ORIGINS).toEqual(["app://kyacode", "https://localhost", "capacitor://localhost", "http://localhost"]);
    for (const o of APP_ORIGINS) {
      const h = corsHeaders(o);
      expect(h["Access-Control-Allow-Origin"]).toBe(o);
      expect(h["Access-Control-Allow-Headers"]).toContain("Authorization");
      expect(h["Access-Control-Allow-Methods"]).toContain("PUT");
      expect(h.Vary).toBe("Origin");
    }
  });
  it("toute autre origine : rien (le navigateur bloque)", () => {
    for (const o of ["https://evil.example", "http://localhost:3000", "app://autre", "null", null]) expect(corsHeaders(o)).toEqual({});
  });
});
