import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_DAY, MAX_FILE, relayHeaders, relayTarget, spend } from "@/lib/linux/relay";

let user: string | null = "awa";
vi.mock("@/lib/app/requestUser", () => ({ currentUserId: async () => user }));
import { GET, POST } from "@/app/api/atelier/route";

const OURS = { "sec-fetch-site": "same-origin", "sec-fetch-dest": "empty" };
const ask = (url: string, init: RequestInit = {}) => new Request(`http://localhost/api/atelier?url=${encodeURIComponent(url)}`, { ...init, headers: { ...OURS, ...(init.headers as object) } });
const site = (...answers: Response[]) => {
  const f = vi.fn(async () => answers.shift()!);
  vi.stubGlobal("fetch", f);
  return f as unknown as ReturnType<typeof vi.fn>;
};
afterEach(() => {
  user = "awa";
  vi.unstubAllGlobals();
});

describe("ce que le relais accepte", () => {
  const ok = (u: string, m = "GET") => "url" in relayTarget(u, m);
  it("les sites utiles, toujours en https", () => {
    const t = relayTarget("http://github.com/a/b", "GET");
    expect("url" in t && t.url.href).toBe("https://github.com/a/b");
    expect(ok("http://raw.githubusercontent.com/a/b/main/x")).toBe(true);
    expect(ok("http://github.com/a/b/git-upload-pack", "POST")).toBe(true);
  });
  it("refuse le reste", () => {
    for (const u of ["http://localhost/", "http://127.0.0.1/", "http://169.254.169.254/latest", "http://[::1]/", "http://github.com.pirate.test/", "http://pirategithub.com/", "http://xwikipedia.org/", "http://github.com:22/", "http://moi:secret@github.com/", "file:///etc/passwd", "ftp://github.com/", "", "n'importe quoi"]) expect(ok(u), u).toBe(false);
    expect(ok("http://github.com/login", "POST")).toBe(false);
    expect(ok("http://github.com/a", "DELETE")).toBe(false);
    expect(ok("http://github.com/a/b/info/refs?service=git-receive-pack")).toBe(false);
    expect(ok("http://github.com/a/b/git-receive-pack", "POST")).toBe(false);
  });
  it("ne transmet ni cookie ni mot de passe", () => {
    const h = relayHeaders(new Headers({ cookie: "c", authorization: "Basic x", "git-protocol": "version=2" }));
    expect([h.get("cookie"), h.get("authorization"), h.get("git-protocol")]).toEqual([null, null, "version=2"]);
  });
  it("compte le volume d'une journée", () => {
    expect(spend("mabiala", MAX_DAY, 1)).toBe(true);
    expect(spend("mabiala", 1, 2)).toBe(false);
    expect(spend("mabiala", 1, 90_000_000)).toBe(true);
  });
});

describe("la route", () => {
  it("demande un compte, et refuse d'être ouverte comme une page", async () => {
    const f = site();
    user = null;
    expect((await GET(ask("http://example.com/"))).status).toBe(403);
    user = "awa";
    expect((await GET(ask("http://example.com/", { headers: { "sec-fetch-dest": "document" } }))).status).toBe(403);
    expect((await GET(ask("http://example.com/", { headers: { "sec-fetch-site": "cross-site" } }))).status).toBe(403);
    expect(f).not.toHaveBeenCalled();
  });
  it("rend le contenu sans jamais le laisser s'exécuter", async () => {
    site(new Response("<script>1</script>", { headers: { "content-type": "text/html", "set-cookie": "a=b" } }));
    const r = await GET(ask("http://example.com/"));
    expect(await r.text()).toBe("<script>1</script>");
    expect(r.headers.get("content-type")).toBe("application/octet-stream");
    expect(r.headers.get("set-cookie")).toBeNull();
  });
  it("revérifie chaque renvoi", async () => {
    const f = site(new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } }));
    expect((await GET(ask("http://github.com/a"))).status).toBe(403);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("un projet privé ne fait pas demander de mot de passe", async () => {
    site(new Response("", { status: 401 }));
    expect((await GET(ask("http://github.com/a/b/info/refs?service=git-upload-pack"))).status).toBe(403);
  });
  it("coupe les fichiers et les envois trop gros", async () => {
    site(new Response("x", { headers: { "content-length": String(MAX_FILE + 1) } }));
    expect((await GET(ask("http://github.com/gros"))).status).toBe(413);
    expect((await POST(ask("http://github.com/a/b/git-upload-pack", { method: "POST", body: new Uint8Array(1_000_001) }))).status).toBe(413);
  });
});
