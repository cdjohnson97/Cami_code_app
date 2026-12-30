import { decode } from "next-auth/jwt";
import { describe, expect, it, vi } from "vitest";
import { cheminEspace, destination } from "@/lib/app/espaces";
import { createAppToken } from "@/lib/app/token";
import { GET } from "@/app/api/app/session/route";

vi.stubEnv("AUTH_SECRET", "secret-de-test");
vi.stubEnv("AUTH_URL", "");
vi.mock("@/lib/cloud/config", () => ({ cloudEnabled: true }));
const S = "https://site.example";
const ID = "507f1f77bcf86cd799439011";

describe("où s'ouvre une adresse dans l'appli", () => {
  it.each([
    [`${S}/eleve`, { ou: "espace", chemin: "/eleve" }],
    [`${S}/enseignant/classes/12?onglet=devoirs`, { ou: "espace", chemin: "/enseignant/classes/12?onglet=devoirs" }],
    [`${S}/`, { ou: "parcours", chemin: "/" }],
    [`${S}/reglages`, { ou: "parcours", chemin: "/reglages" }],
    [`${S}/login?callbackUrl=/eleve`, { ou: "connexion" }],
    [`${S}/au-revoir`, { ou: "deconnexion" }],
    [`${S}/eleveur`, { ou: "navigateur", url: `${S}/eleveur` }],
    ["https://autre.example/eleve", { ou: "navigateur", url: "https://autre.example/eleve" }],
    ["javascript:alert(1)", { ou: "rien" }],
    ["intent://x", { ou: "rien" }],
  ])("%s", (url, attendu) => expect(destination(url, S)).toEqual(attendu));

  it("n'accepte que nos pages d'espace", () => {
    expect(cheminEspace("/eleve/devoirs")).toBe("/eleve/devoirs");
    for (const faux of [null, "", "//pirate.example/eleve", "/\\pirate.example/eleve", "https://pirate.example/eleve", "/login", "/eleve/../login", "/\t/pirate.example/eleve"]) expect(cheminEspace(faux)).toBeNull();
  });
});

describe("GET /api/app/session", () => {
  const demander = async (vers: string, jeton?: string, proto = "https") =>
    GET(new Request(`${S}/api/app/session?vers=${encodeURIComponent(vers)}`, { headers: { "x-forwarded-proto": proto, ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) } }));
  const jeton = async () => (await createAppToken(ID, "secret-de-test")).token;

  it.each([["https", "__Secure-authjs.session-token"], ["http", "authjs.session-token"]])("ouvre une vraie session du site (%s)", async (proto, nom) => {
    const r = await demander("/eleve", await jeton(), proto);
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe("/eleve");
    const cookie = r.headers.get("set-cookie")!;
    expect(cookie.startsWith(`${nom}=`)).toBe(true);
    expect(cookie).toContain("HttpOnly");
    expect(cookie.includes("; Secure")).toBe(proto === "https");
    const lu = await decode({ token: cookie.slice(nom.length + 1).split(";")[0], secret: "secret-de-test", salt: nom });
    expect(lu?.sub).toBe(ID);
  });

  it("refuse sans jeton, avec un faux jeton, ou vers une autre page", async () => {
    expect((await demander("/eleve")).status).toBe(401);
    expect((await demander("/eleve", "faux")).status).toBe(401);
    const r = await demander("//pirate.example/eleve", await jeton());
    expect(r.status).toBe(400);
    expect(r.headers.get("set-cookie")).toBeNull();
  });
});
