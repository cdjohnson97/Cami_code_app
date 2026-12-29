import { readdirSync, readFileSync } from "node:fs";
import { ObjectId } from "mongodb";
import { expect, it, vi } from "vitest";

// Une route qui ne reconnaît que le cookie du site répond « non connecté » aux applis (jeton d'appareil).
vi.stubEnv("AUTH_SECRET", "secret-de-test");
const eleve = new ObjectId();
const entetes = vi.hoisted(() => ({ h: new Headers() }));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("next/headers", () => ({ headers: async () => entetes.h }));
vi.mock("@/lib/cloud/config", () => ({ cloudEnabled: true }));
vi.mock("@/lib/cloud/live", () => ({ notesFor: async () => [], recordBeat: async () => false }));
vi.mock("@/lib/cloud/mongo", () => ({ collections: () => ({ users: { findOne: async () => ({}) } }) }));

it("« es-tu dans VS Code ? » reconnaît le jeton des applis (sinon elles perdaient la connexion)", async () => {
  const { createAppToken } = await import("@/lib/app/token");
  const { GET } = await import("@/app/api/app/presence/route");
  expect((await GET()).status).toBe(401);
  entetes.h = new Headers({ Authorization: `Bearer ${(await createAppToken(eleve.toHexString(), "secret-de-test")).token}` });
  expect((await GET()).status).toBe(200);
});

it("aucune route d'API ne lit le cookie toute seule", () => {
  const routes = readdirSync("src/app/api", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("route.ts"));
  expect(routes.length).toBeGreaterThan(20);
  expect(routes.filter((f) => /\bauth\(\)/.test(readFileSync(`src/app/api/${f}`, "utf8")))).toEqual([]);
});
