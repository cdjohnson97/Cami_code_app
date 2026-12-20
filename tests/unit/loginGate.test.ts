import { afterEach, describe, expect, it, vi } from "vitest";
import { sessionActuelle } from "@/lib/authClient";
import { gateState } from "@/lib/loginGate";

const base = { enabled: true, online: true, signedIn: false, loading: false, unreachable: false, known: false };

describe("gateState : ne jamais bloquer un·e élève hors ligne", () => {
  it("demande la connexion seulement quand le serveur a dit que personne n'est connecté", () => {
    expect(gateState(base)).toBe("wall");
    expect(gateState({ ...base, signedIn: true })).toBe("open");
    expect(gateState({ ...base, enabled: false })).toBe("open");
  });
  it("ouvre hors ligne, et quand le serveur ne répond pas alors que l'appareil se dit en ligne", () => {
    expect(gateState({ ...base, online: false, loading: true })).toBe("open");
    expect(gateState({ ...base, unreachable: true })).toBe("open");
  });
  it("n'attend pas le serveur sur un appareil qui a déjà un compte", () => {
    expect(gateState({ ...base, loading: true })).toBe("checking");
    expect(gateState({ ...base, loading: true, known: true })).toBe("open");
  });
});

describe("sessionActuelle", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("rend le compte, ou null si le serveur dit que personne n'est là", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ user: { id: "a1", name: "Junior" } }));
    expect(await sessionActuelle()).toEqual({ id: "a1", name: "Junior", email: null, image: null });
    vi.stubGlobal("fetch", async () => Response.json(null));
    expect(await sessionActuelle()).toBeNull();
  });
  it("lève une erreur (jamais null) sans réseau, en panne, ou quand rien ne répond", async () => {
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("Failed to fetch")));
    await expect(sessionActuelle()).rejects.toThrow();
    vi.stubGlobal("fetch", async () => new Response("", { status: 502 }));
    await expect(sessionActuelle()).rejects.toThrow();
    vi.stubGlobal("fetch", (_: string, init: RequestInit) => new Promise((_ok, no) => init.signal!.addEventListener("abort", () => no(new Error("abort")))));
    await expect(sessionActuelle(20)).rejects.toThrow();
  });
});
