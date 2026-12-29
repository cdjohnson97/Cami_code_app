import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api";
import { plateforme, estAppli, type PontNatif } from "@/lib/plateforme";

// Le parcours parle au serveur par un seul point d'entrée : le même site sur le web (cookie de session),
// le serveur distant avec le jeton d'appareil dans le logiciel PC / l'appli Android.

const SERVEUR = "https://cami-ze8d.onrender.com";
type Appel = { url: string; init?: RequestInit };

function installer(pont: Partial<PontNatif> | null, reponses: number[]) {
  const appels: Appel[] = [];
  const g = globalThis as unknown as { window?: { kyacodeNatif?: unknown } };
  g.window = pont ? { kyacodeNatif: { plateforme: "electron", serveur: SERVEUR, ...pont } } : {};
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    appels.push({ url, init });
    return new Response("{}", { status: reponses.shift() ?? 200 });
  });
  return appels;
}
const auth = (a: Appel) => new Headers(a.init?.headers).get("Authorization");

afterEach(() => {
  vi.unstubAllGlobals();
  delete (globalThis as { window?: unknown }).window;
});

describe("plateforme", () => {
  it("web par défaut, appli quand le pont natif est là", () => {
    installer(null, []);
    expect(plateforme()).toBe("web");
    expect(estAppli()).toBe(false);
    installer({}, []);
    expect(plateforme()).toBe("electron");
    expect(estAppli()).toBe(true);
  });
});

describe("apiFetch", () => {
  it("sur le web : même adresse, sans jeton", async () => {
    const appels = installer(null, [200]);
    const r = await apiFetch("/api/me", { cache: "no-store" });
    expect(r.status).toBe(200);
    expect(appels[0].url).toBe("/api/me");
    expect(auth(appels[0])).toBeNull();
    expect(appels[0].init?.cache).toBe("no-store");
  });
  it("dans l'appli : serveur distant + jeton d'appareil, en-têtes gardés", async () => {
    const appels = installer({ lireJeton: async () => "j1" }, [200]);
    await apiFetch("/api/me", { method: "PUT", headers: { "Content-Type": "application/json" } });
    expect(appels[0].url).toBe(`${SERVEUR}/api/me`);
    expect(auth(appels[0])).toBe("Bearer j1");
    expect(new Headers(appels[0].init?.headers).get("Content-Type")).toBe("application/json");
  });
  it("dans l'appli sans jeton : pas d'en-tête Authorization", async () => {
    const appels = installer({ lireJeton: async () => null }, [401]);
    const r = await apiFetch("/api/me");
    expect(r.status).toBe(401);
    expect(auth(appels[0])).toBeNull();
  });
  it("jeton refusé (401) : il est oublié, la réponse est rendue telle quelle", async () => {
    const ecrits: (string | null)[] = [];
    installer({ lireJeton: async () => "vieux", ecrireJeton: async (j) => void ecrits.push(j) }, [401]);
    const r = await apiFetch("/api/me");
    expect(r.status).toBe(401);
    expect(ecrits).toEqual([null]);
  });
  it("un refus d'une autre adresse ne fait pas perdre la connexion", async () => {
    const ecrits: (string | null)[] = [];
    installer({ lireJeton: async () => "bon", ecrireJeton: async (j) => void ecrits.push(j) }, [401, 401]);
    await apiFetch("/api/app/presence");
    await apiFetch("/api/me/photo");
    expect(ecrits).toEqual([]);
  });
  it("hors-ligne : l'erreur réseau remonte (l'appelant la gère comme sur le web)", async () => {
    installer({ lireJeton: async () => "j1" }, []);
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(apiFetch("/api/me")).rejects.toThrow("Failed to fetch");
  });
});

describe("authClient dans l'appli", () => {
  it("sans jeton : personne, et aucun appel au serveur", async () => {
    const { sessionActuelle } = await import("@/lib/authClient");
    const appels = installer({ lireJeton: async () => null }, []);
    expect(await sessionActuelle()).toBeNull();
    expect(appels).toEqual([]);
  });
  it("connexion : ouvre /app-connexion dans le navigateur avec le retour kyacode://auth", async () => {
    const { ouvrirConnexion } = await import("@/lib/authClient");
    const ouverts: string[] = [];
    installer({ ouvrirExterne: async (u) => void ouverts.push(u) }, []);
    await ouvrirConnexion();
    expect(ouverts).toEqual([`${SERVEUR}/app-connexion?retour=kyacode%3A%2F%2Fauth`]);
  });
  it("le code reçu est échangé contre un jeton, rangé par l'appli", async () => {
    const { terminerConnexion } = await import("@/lib/authClient");
    const ecrits: (string | null)[] = [];
    const appels: Appel[] = [];
    (globalThis as unknown as { window: unknown }).window = { kyacodeNatif: { plateforme: "electron", serveur: SERVEUR, lireJeton: async () => ecrits.at(-1) ?? null, ecrireJeton: async (j: string | null) => void ecrits.push(j) } };
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      appels.push({ url, init });
      return Response.json({ token: "neuf", expiresAt: 1 });
    });
    expect(await terminerConnexion("abc")).toBe(true);
    expect(appels[0].url).toBe(`${SERVEUR}/api/app/jeton`);
    expect(JSON.parse(String(appels[0].init?.body))).toEqual({ code: "abc" });
    expect(ecrits).toEqual(["neuf"]);
  });
  it("un code rejoué (déjà utilisé, 401) n'efface pas le jeton qui vient d'être rangé", async () => {
    const { terminerConnexion } = await import("@/lib/authClient");
    let jeton: string | null = "neuf";
    const appels = installer({ lireJeton: async () => jeton, ecrireJeton: async (j) => void (jeton = j) }, [401]);
    expect(await terminerConnexion("deja-servi")).toBe(false);
    expect(auth(appels[0])).toBeNull();
    expect(jeton).toBe("neuf");
  });
  it("le même code reçu deux fois n'est échangé qu'une fois", async () => {
    const { terminerConnexion } = await import("@/lib/authClient");
    const appels = installer({ lireJeton: async () => null, ecrireJeton: async () => {} }, [401, 401]);
    await Promise.all([terminerConnexion("double"), terminerConnexion("double")]);
    expect(appels).toHaveLength(1);
  });
  it("la page de connexion (email) demande aussi le retour vers l'appli", async () => {
    const { ouvrirPageConnexion } = await import("@/lib/authClient");
    const ouverts: string[] = [];
    installer({ ouvrirExterne: async (u) => void ouverts.push(u) }, []);
    await ouvrirPageConnexion();
    expect(ouverts).toEqual([`${SERVEUR}/app-connexion?retour=kyacode%3A%2F%2Fauth`]);
  });
});
