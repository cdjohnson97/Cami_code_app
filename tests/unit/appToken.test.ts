import { describe, expect, it } from "vitest";
import { bearerToken, createAppToken, safeAppReturn, verifyAppToken } from "@/lib/app/token";

const SECRET = "un-secret-de-test-assez-long-pour-jose-0123456789";

describe("jeton d'appareil (extension VS Code, applis)", () => {
  it("relit l'id de l'utilisateur dans un jeton qu'on vient de fabriquer", async () => {
    const { token, expiresAt } = await createAppToken("64b7f0c2a1b2c3d4e5f60718", SECRET);
    expect(await verifyAppToken(token, SECRET)).toBe("64b7f0c2a1b2c3d4e5f60718");
    expect(expiresAt - Date.now()).toBeGreaterThan(89 * 24 * 3600 * 1000);
  });

  it("refuse un jeton signé avec un autre secret, abîmé ou vide", async () => {
    const { token } = await createAppToken("64b7f0c2a1b2c3d4e5f60718", SECRET);
    expect(await verifyAppToken(token, SECRET + "x")).toBeNull();
    expect(await verifyAppToken(token.slice(0, -4) + "AAAA", SECRET)).toBeNull();
    expect(await verifyAppToken("", SECRET)).toBeNull();
  });

  it("refuse un cookie de session du site passé pour un jeton d'appareil", async () => {
    const { encode } = await import("next-auth/jwt");
    const cookie = await encode({ token: { sub: "64b7f0c2a1b2c3d4e5f60718" }, secret: SECRET, salt: "authjs.session-token" });
    expect(await verifyAppToken(cookie, SECRET)).toBeNull();
  });

  it("lit l'en-tête Authorization: Bearer", () => {
    expect(bearerToken(new Request("http://x", { headers: { authorization: "Bearer abc.def" } }))).toBe("abc.def");
    expect(bearerToken(new Request("http://x"))).toBeNull();
    expect(bearerToken(new Request("http://x", { headers: { authorization: "Basic abc" } }))).toBeNull();
  });

  it("n'accepte comme adresse de retour que VS Code et les applis KyaCode", () => {
    expect(safeAppReturn("vscode://kyacode.kyacode/auth")).toBe("vscode://kyacode.kyacode/auth");
    expect(safeAppReturn("vscode-insiders://kyacode.kyacode/auth")).toBe("vscode-insiders://kyacode.kyacode/auth");
    expect(safeAppReturn("kyacode://auth")).toBe("kyacode://auth");
    expect(safeAppReturn("https://pirate.example/vol")).toBeNull();
    expect(safeAppReturn("vscode://autre.extension/auth")).toBeNull();
    expect(safeAppReturn("javascript:alert(1)")).toBeNull();
    expect(safeAppReturn(null)).toBeNull();
  });
});
