import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import type { ChatEvent } from "@/lib/chatLive";
import { classe, collections, db, grace, intrus, junior, prof } from "./fakeClass";

// Les vraies routes de la discussion, avec une fausse base : qui reçoit quoi, en direct.
const who = vi.hoisted(() => ({ id: "" }));
vi.mock("@/lib/app/requestUser", () => ({ currentUserId: async () => who.id }));
vi.mock("@/app/admin/access", () => ({ checkAdminAccess: async () => null }));
vi.mock("@/lib/cloud/config", () => ({ cloudEnabled: true }));
vi.mock("@/lib/cloud/push", () => ({ notify: () => {} }));
vi.mock("@/lib/cloud/mongo", async () => ({ collections: (await import("./fakeClass")).collections }));
void collections;

const chat = await import("@/app/api/classes/[id]/messages/route");
const flux = await import("@/app/api/classes/[id]/messages/flux/route");
const classesRoute = await import("@/app/api/classes/route");
const relay = await import("@/lib/cloud/relay");
const { MAX_PER_USER } = await import("@/lib/realtime");

const id = classe.toHexString();
const ctx = { params: Promise.resolve({ id }) };
const req = (q = "", init?: RequestInit) => new Request(`http://x/api/classes/${id}/messages${q}`, init);
const as = (u: ObjectId) => void (who.id = u.toHexString());
const post = (u: ObjectId, body: object, q = "") => (as(u), chat.POST(req(q, { method: "POST", body: JSON.stringify(body) }), ctx));

const opened: (() => void)[] = [];
/** Ouvre la discussion en direct ; `got` se remplit tout seul. */
async function listen(u: ObjectId, q = "") {
  as(u);
  const stop = new AbortController();
  const r = await flux.GET(req(q, { signal: stop.signal }), ctx);
  const got: ChatEvent[] = [];
  const state = { status: r.status, got, closed: false, stop: () => stop.abort(), headers: r.headers };
  if (r.status !== 200) return state;
  opened.push(state.stop);
  void (async () => {
    const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      for (const line of value.split("\n")) if (line.startsWith("data: ")) got.push(JSON.parse(line.slice(6)) as ChatEvent);
    }
    state.closed = true;
  })();
  await tick();
  return state;
}
const tick = () => new Promise((r) => setTimeout(r, 15));
const kinds = (s: { got: ChatEvent[] }) => s.got.map((e) => e.type);

beforeEach(async () => {
  opened.splice(0).forEach((f) => f());
  await tick();
  Object.assign(db, { events: [], down: false, messages: [], seen: {}, members: [junior, grace] });
});

describe("la discussion en direct", () => {
  it("un message arrive aussitôt à tous ceux qui ont ouvert la discussion, avec sa citation", async () => {
    const [p, g] = [await listen(prof), await listen(grace)];
    expect(p.headers.get("cache-control")).toContain("no-transform");
    const first = (await (await post(junior, { text: "Bonjour" })).json()) as { id: string };
    await post(prof, { text: "Mbote !", replyTo: first.id });
    await tick();
    for (const s of [p, g]) {
      expect(kinds(s)).toEqual(["pret", "message", "message"]);
      expect(s.got[2]).toMatchObject({ message: { text: "Mbote !", authorName: "Mme Bénie", replyTo: { id: first.id, text: "Bonjour", authorName: "Junior" } } });
    }
  });

  it("les messages privés ne partent ni dans la classe, ni chez un·e autre élève", async () => {
    const q = `?eleve=${junior.toHexString()}`;
    const [room, g, p] = [await listen(junior), await listen(grace), await listen(prof, q)];
    expect((await listen(grace, q)).status).toBe(403);
    expect((await listen(intrus)).status).toBe(403);
    await post(junior, { text: "Secret" }, q);
    await tick();
    expect(kinds(room)).toEqual(["pret"]);
    expect(kinds(g)).toEqual(["pret"]);
    expect(kinds(p)).toEqual(["pret", "message"]);
  });

  it("« écrit » ne relit pas l'accès en base (seulement le relais), et ne revient pas à son auteur·rice", async () => {
    const [j, g] = [await listen(junior), await listen(grace)];
    db.calls = 0;
    await post(junior, { typing: true });
    await tick();
    expect(db.calls).toBeLessThanOrEqual(2); // déposer l'événement et, de temps en temps, faire le ménage
    expect(kinds(g)).toEqual(["pret", "ecrit"]);
    expect(kinds(j)).toEqual(["pret"]);
    expect((await post(intrus, { typing: true })).status).toBe(403);
  });

  it("« Vu » : l'autre le reçoit en privé, jamais dans la discussion de classe", async () => {
    const q = `?eleve=${junior.toHexString()}`;
    const j = await listen(junior, q);
    await post(prof, { seen: true }, q);
    await tick();
    expect(j.got[1]).toMatchObject({ type: "vu", id: prof.toHexString() });
    expect(db.seen[prof.toHexString()][`prive:${id}:${junior.toHexString()}`]).toBeInstanceOf(Date);
    const g = await listen(grace);
    await post(junior, { seen: true });
    await tick();
    expect(kinds(g)).toEqual(["pret"]);
  });

  it("une suppression arrive aussi en direct", async () => {
    const g = await listen(grace);
    const m = (await (await post(junior, { text: "oups" })).json()) as { id: string };
    as(grace);
    expect((await chat.DELETE(req(`?message=${m.id}`), ctx)).status).toBe(403);
    as(junior);
    await chat.DELETE(req(`?message=${m.id}`), ctx);
    await tick();
    expect(g.got.at(-1)).toEqual({ type: "supprime", id: m.id });
  });

  it("un·e élève retiré·e de la classe est coupé·e tout de suite", async () => {
    const g = await listen(grace);
    as(prof);
    const r = await classesRoute.POST(new Request("http://x", { method: "POST", body: JSON.stringify({ action: "removeMember", classId: id, userId: grace.toHexString() }) }));
    expect(r.status).toBe(200);
    await post(junior, { text: "Elle est partie" });
    await tick();
    expect(g.closed).toBe(true);
    expect(kinds(g)).toEqual(["pret"]);
    expect((await listen(grace)).status).toBe(403);
  });

  it("trop de fenêtres : refusé, et une fenêtre fermée libère sa place", async () => {
    const open = [];
    for (let i = 0; i < MAX_PER_USER; i++) open.push(await listen(junior));
    expect((await listen(junior)).status).toBe(429);
    open[0].stop();
    await tick();
    expect((await listen(junior)).status).toBe(200);
  });
});

describe("deux serveurs sur la même base (site local et site en ligne)", () => {
  const other = (what: object) => db.events.push({ _id: new ObjectId(), from: "autre-serveur", at: new Date(), ...what });
  const room = `chat:${id}`;

  it("ce qui se passe sur l'autre serveur arrive ici, une seule fois, sauf à son auteur·rice", async () => {
    const [g, j] = [await listen(grace), await listen(junior)];
    other({ room, event: { type: "ecrit", id: junior.toHexString(), name: "Junior" }, except: junior.toHexString() });
    other({ room, event: { type: "message", message: { id: "m", text: "Depuis l'autre site" } }, except: null });
    await relay.readOthers();
    await relay.readOthers();
    await tick();
    expect(kinds(g)).toEqual(["pret", "ecrit", "message"]);
    expect(kinds(j)).toEqual(["pret", "message"]);
  });

  it("ce qui se passe ici est déposé pour l'autre serveur, et ne revient pas en double", async () => {
    const g = await listen(grace);
    await post(junior, { text: "Bonjour" });
    await post(junior, { typing: true });
    await relay.readOthers();
    await tick();
    expect(db.events.map((e) => (e.event as ChatEvent).type)).toEqual(["message", "ecrit"]);
    expect(db.events[0]).toMatchObject({ room, except: null });
    expect(kinds(g)).toEqual(["pret", "message", "ecrit"]);
  });

  it("un·e élève retiré·e sur l'autre serveur est coupé·e ici aussi", async () => {
    const g = await listen(grace);
    other({ leave: { userId: grace.toHexString(), classId: id } });
    await relay.readOthers();
    await tick();
    expect(g.closed).toBe(true);
  });

  it("la lecture tourne toute seule, et un relais en panne fait relire les listes au lieu de les figer", async () => {
    await new Promise((r) => setTimeout(r, 2500)); // l'écoute des tests précédents s'arrête d'elle-même
    vi.useFakeTimers();
    try {
      const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
      as(grace);
      const got: string[] = [];
      const r = await flux.GET(req(""), ctx);
      const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader();
      void (async () => { for (;;) { const x = await reader.read(); if (x.done) return; for (const l of x.value.split("\n")) if (l.startsWith("data: ")) got.push((JSON.parse(l.slice(6)) as ChatEvent).type); } })();
      other({ room, event: { type: "supprime", id: "m" }, except: null });
      await wait(1500);
      expect(got).toEqual(["pret", "supprime"]);
      db.down = true;
      const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
      await wait(23_000);
      expect(got.filter((k) => k === "pret").length).toBe(3);
      expect(quiet).toHaveBeenCalledTimes(1);
      quiet.mockRestore();
      await reader.cancel();
    } finally {
      vi.useRealTimers();
    }
  });
});
