import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { csvCell } from "@/lib/csv";
import { makeCode } from "@/lib/classCode";
import { clientIp } from "@/lib/rateLimit";
import { MAX_API_BYTES, refusal } from "@/lib/requestGuard";
import { hashPassword } from "@/lib/passwordHash";

const h = (o: Record<string, string>) => new Headers(o);

describe("écritures venues d'un autre site", () => {
  it("refusées, avec ou sans l'en-tête moderne du navigateur", () => {
    expect(refusal("POST", h({ "sec-fetch-site": "cross-site", origin: "https://piege.test" }))?.status).toBe(403);
    expect(refusal("DELETE", h({ "sec-fetch-site": "same-site" }))?.status).toBe(403);
    expect(refusal("PUT", h({ origin: "https://piege.test", host: "kyacode.test" }))?.status).toBe(403);
    expect(refusal("POST", h({ origin: "null", host: "kyacode.test" }))?.status).toBe(403);
  });
  it("le site, les applis, VS Code et les lectures passent", () => {
    expect(refusal("POST", h({ "sec-fetch-site": "same-origin", origin: "https://kyacode.test" }))).toBeNull();
    expect(refusal("PUT", h({ origin: "https://kyacode.test", host: "0.0.0.0:3000", "x-forwarded-host": "kyacode.test" }))).toBeNull();
    expect(refusal("PUT", h({ origin: "app://kyacode", "sec-fetch-site": "cross-site" }))).toBeNull();
    expect(refusal("POST", h({ origin: "https://localhost", "sec-fetch-site": "cross-site" }))).toBeNull();
    expect(refusal("POST", h({}))).toBeNull();
    expect(refusal("GET", h({ "sec-fetch-site": "cross-site" }))).toBeNull();
  });
  it("un corps démesuré est refusé", () => expect(refusal("POST", h({ "content-length": String(MAX_API_BYTES + 1) }))?.status).toBe(413));
});

describe("adresse du client", () => {
  afterEach(() => vi.unstubAllEnvs());
  const ip = (o: Record<string, string>) => clientIp(new Request("http://x", { headers: o }));
  it("une adresse inventée ne change rien", () => {
    vi.stubEnv("RENDER", "true");
    expect(ip({ "x-forwarded-for": "6.6.6.6, 41.1.1.1, 10.0.0.1", "cf-connecting-ip": "41.1.1.1" })).toBe("41.1.1.1");
    vi.stubEnv("RENDER", "");
    vi.stubEnv("RAILWAY_ENVIRONMENT_ID", "e");
    expect(ip({ "x-forwarded-for": "6.6.6.6", "x-real-ip": "41.1.1.2" })).toBe("41.1.1.2");
    vi.stubEnv("RAILWAY_ENVIRONMENT_ID", "");
    expect(ip({ "x-forwarded-for": "6.6.6.6, 41.1.1.3", "cf-connecting-ip": "6.6.6.6" })).toBe("41.1.1.3");
    expect(ip({})).toBe("unknown");
  });
});

it("une case du CSV n'est jamais une formule", () => {
  expect(csvCell('=LIEN("http://piege.test")')).toBe(`"'=LIEN(""http://piege.test"")"`);
  for (const s of ["+1", "-1", "@a", "  =1", "\t=1"]) expect(csvCell(s)).toBe(`"'${s}"`);
  expect(csvCell("Exaucé \"Junior\"")).toBe('"Exaucé ""Junior"""');
  expect(csvCell(null)).toBe('""');
});

it("codes de classe : 6 signes sans ambiguïté", () => {
  for (let i = 0; i < 50; i++) expect(makeCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
});

// ---- la connexion par email, avec une fausse base ----
type User = { _id: ObjectId; email: string; name?: string; passwordHash?: string; passwordSalt?: string };
const db = vi.hoisted(() => ({ users: [] as unknown[], twin: false }));
const conf = vi.hoisted(() => ({ authorize: null as null | ((c: object, r: Request) => Promise<{ email: string }>) }));
vi.mock("next-auth", () => ({
  default: (c: { providers: { authorize?: typeof conf.authorize }[] }) => ((conf.authorize = c.providers[1].authorize!), { handlers: {}, auth: {}, signIn: {}, signOut: {} }),
  CredentialsSignin: class extends Error { code = ""; },
}));
vi.mock("next-auth/providers/google", () => ({ default: {} }));
vi.mock("next-auth/providers/credentials", () => ({ default: (o: object) => o }));
vi.mock("@auth/mongodb-adapter", () => ({ MongoDBAdapter: () => ({}) }));
vi.mock("@/lib/cloud/mongo", () => ({
  getMongoClient: () => null,
  MONGODB_DB: "x",
  collections: () => ({
    users: {
      findOne: async (f: { email?: string; _id?: ObjectId & { $ne?: ObjectId } }) =>
        (db.users as User[]).find((u) => (f.email === undefined || u.email === f.email) && (!f._id || (f._id.$ne ? !u._id.equals(f._id.$ne) : u._id.equals(f._id)))) ?? null,
      insertOne: async (u: User) => {
        if (db.twin) db.users.push({ _id: new ObjectId(), email: u.email });
        db.users.push(u);
        return { insertedId: u._id };
      },
      deleteOne: async (f: { _id: ObjectId }) => void (db.users = (db.users as User[]).filter((u) => !u._id.equals(f._id))),
    },
  }),
}));

describe("se connecter", { timeout: 30_000 }, () => {
  beforeEach(async () => {
    (globalThis as { __camiRateLimit?: Map<string, unknown> }).__camiRateLimit?.clear();
    db.twin = false;
    db.users = [{ _id: new ObjectId(), email: "junior@exemple.test", passwordSalt: "s", passwordHash: await hashPassword("bon-mot-de-passe", "s") }];
    await import("@/auth");
  });
  const go = (body: object, ip = "41.1.1.1") =>
    conf.authorize!(body, new Request("http://x", { headers: { "x-forwarded-for": ip } })).then(() => "ok", (e: { code: string }) => e.code);
  const signin = (password: string, ip?: string, email = "junior@exemple.test") => go({ email, password, action: "signin" }, ip);

  it("les connexions réussies ne bloquent pas une école, 10 essais ratés bloquent", async () => {
    for (let i = 0; i < 15; i++) expect(await signin("bon-mot-de-passe")).toBe("ok");
    for (let i = 0; i < 10; i++) expect(await signin("faux-mot-de-passe")).toBe("credentials");
    expect(await signin("bon-mot-de-passe")).toBe("rate_limited");
    expect(await signin("bon-mot-de-passe", "41.9.9.9")).toBe("ok"); // la vraie personne, ailleurs, n'est pas bloquée
  });
  it("des essais lancés tous ensemble ne passent pas non plus", async () => {
    const all = await Promise.all(Array.from({ length: 30 }, () => signin("faux-mot-de-passe")));
    expect(all.filter((c) => c === "credentials")).toHaveLength(10);
  });
  it("100 ratés depuis une même adresse, tous comptes confondus", async () => {
    for (let i = 0; i < 100; i++) await signin("faux", undefined, `inconnu${i}@exemple.test`);
    expect(await signin("bon-mot-de-passe")).toBe("rate_limited");
  });
  it("deux inscriptions au même instant ne laissent pas deux comptes", async () => {
    db.twin = true;
    expect(await go({ email: "grace@exemple.test", password: "assez-long-ici", action: "signup" })).toBe("email_taken");
    expect((db.users as User[]).filter((u) => u.email === "grace@exemple.test")).toHaveLength(1);
  });
});
