import { describe, expect, it } from "vitest";
import { findHtmlMission, HTML_CHAPTERS, HTML_MISSIONS, judgeHtml, MAX_HTML } from "@/lib/html/course";
import { color, Page, parseCss, parseHtml } from "@/lib/html/page";
import { applyCompletion, getCompletions } from "@/lib/completions";
import { smartEnter } from "@/lib/editorKeys";
import { highlightCode } from "@/lib/highlight";
import { IMAGES, previewDoc } from "@/lib/html/preview";
import { allChapters, isChapterUnlocked, totalExerciseCount } from "@/lib/progress";
import { verifyNewCompletions } from "@/lib/cloud/verifyCompletions";

const judge = (id: string, code: string) => judgeHtml(findHtmlMission(id)!, code);
const sol = (id: string) => findHtmlMission(id)!.solution;

describe("les missions HTML", () => {
  it.each(HTML_MISSIONS.map((m) => [m.id, m] as const))("%s : le départ échoue, la solution réussit", (_id, m) => {
    expect(judgeHtml(m, m.starter ?? "").ok).toBe(false);
    const v = judgeHtml(m, m.solution);
    expect(v.message).toBe(m.win);
    expect(v.ok).toBe(true);
    expect(m.solution.length).toBeLessThan(MAX_HTML);
    expect(m.hints.length).toBeGreaterThan(0);
  });

  it("identifiants uniques, rangés dans leur chapitre", () => {
    expect(new Set(HTML_MISSIONS.map((m) => m.id)).size).toBe(HTML_MISSIONS.length);
    for (const c of HTML_CHAPTERS) for (const m of c.missions) expect(m.id.startsWith(`${c.id}-`)).toBe(true);
  });

  it("une bonne page écrite autrement passe aussi", () => {
    expect(judge("html-1-1", "<H1 class='x'>\n chez  maman ALBERTINE </H1>").ok).toBe(true);
    expect(judge("html-4-1", "<style>h1{color:rgb(0, 120, 0)}</style><h1>Chez</h1>").ok).toBe(true);
    expect(judge("html-4-1", '<h1 style="color: green">Chez</h1>').ok).toBe(true);
    expect(judge("html-3-4", '<form><label>Nom <input type="text"></label><label>Tél <input type="tel"></label><button>Commander</button></form>').ok).toBe(true);
    expect(judge("html-5-4", sol("html-5-4").replace("flex-direction: column", "display: block")).ok).toBe(true);
  });

  it("les raccourcis sont refusés, avec la raison", () => {
    const no = (id: string, from: string, to: string) => {
      expect(sol(id)).toContain(from);
      const v = judge(id, sol(id).replace(from, to));
      expect(v.ok).toBe(false);
      return v.message;
    };
    expect(no("html-2-5", '"#horaires"', '"#produits"')).toContain("Horaires");
    expect(no("html-2-5", "+242060000000", "+242060000001")).toContain("pas les mêmes");
    expect(no("html-3-3", "5300", "5800")).toContain("total");
    expect(no("html-3-3", "<td>3</td>", "<td>4</td>")).toContain("quantité (3)");
    expect(no("html-4-3", ".prix {", "p {")).toContain("pas p");
    expect(no("html-4-4", "#212121", "#9E9E9E")).toContain("contraste");
    expect(no("html-5-2", "max-width", "width")).toContain("max-width");
    expect(no("html-5-3", "max-width: 900px", "width: 900px")).toContain("déborde");
    expect(no("html-6-1", "</h1>", "</h1><!-- 4821 -->")).toContain("Mobile Money");
    expect(no("html-6-2", 'id="quartier"', 'id="cartier"')).toContain("étiquette");
    expect(no("html-6-3", "500 FCFA, dans", "500 FCFA, dans tout le pays et")).toContain("Brazzaville");
    // un lien garde son bleu sur un fond foncé, comme dans un vrai navigateur
    expect(no("html-6-5", "background: #FFF3E0;\n            color: #3E2723", "background: #1B1B1B;\n            color: white")).toContain("contraste");
    // la règle @media placée avant l'autre : la seconde gagne
    const boxes = sol("html-5-4").match(/<div[\s\S]*<\/div>/)![0];
    expect(judge("html-5-4", `<style>@media (max-width:600px){.produits{flex-direction:column}} .produits{display:flex;flex-direction:row}</style>${boxes}`).ok).toBe(false);
  });
});

describe("lecture de la page", () => {
  const err = (s: string) => parseHtml(s).problem;

  it("explique la première erreur, avec sa ligne", () => {
    expect(err("<h1>a</h2>")).toMatchObject({ line: 1, message: expect.stringContaining("<h1>") });
    expect(err("<ul>\n<li>a\n</ul>")).toMatchObject({ line: 3, message: expect.stringContaining("</li>") });
    expect(err("<p>a")).toMatchObject({ line: 1, message: expect.stringContaining("</p>") });
    expect(err("a</p>")!.message).toContain("pas été ouverte");
    expect(err('<img src="a.png>\n<p>x</p>')!.message).toContain("guillemet");
    expect(err("<img src=a.png>")!.message).toContain("guillemets");
    expect(err("<p\n<b>x</b>")!.message).toContain("Il manque >");
    expect(err("<!-- x")!.message).toContain("-->");
    expect(err("<style>h1{}")!.message).toContain("</style>");
    expect(err("2 < 3 & <br> <br/> <p>ok</p>")).toBeNull();
  });

  it("finit toujours, même sur un texte abîmé", () => {
    const s = sol("html-6-4");
    for (let i = 0; i < s.length; i += 3) {
      for (const bad of [s.slice(0, i), s.slice(i), s.slice(0, i) + s.slice(i + 2)]) expect(() => new Page(bad)).not.toThrow();
    }
    expect(() => new Page("<b>".repeat(2600))).not.toThrow();
  });

  it("explique les erreurs de CSS", () => {
    const css = (s: string) => parseCss(s).problem;
    expect(css("h1 {\n color: red\n background: blue;\n}")).toMatchObject({ line: 2, message: expect.stringContaining("« ; »") });
    expect(css("h1 { color red; }")!.message).toContain("« : »");
    expect(css("h1 { color: red;")!.message).toContain("accolade }");
    expect(css("h1 { color: red; p { color: blue; }")!.message).toContain("accolade }");
    expect(css("h1 { color: red; } }")!.message).toContain("en trop");
    expect(css("/* a { */ a:hover { color: red } @keyframes x { from { color: red } } h1{}")).toBeNull();
  });

  it("cascade : classe avant balise, dernier à égalité, héritage, écran", () => {
    const p = new Page("<style>.a{color:red} p{color:blue} p{color:green} body{font-size:20px} div > p{margin:1px} @media (max-width:600px){.a{color:black}}</style><body><div><p class='a b'>x</p><p>y</p></div></body>");
    const [x, y] = p.all("p");
    expect([p.css(x, "color"), p.css(x, "color", 360), p.css(y, "color"), p.css(y, "font-size"), p.css(y, "margin-left"), p.css(y, "padding")]).toEqual(["red", "black", "green", "20px", "1px", null]);
    expect(p.all(".a.b, h1").length).toBe(1);
    expect(p.contrast(y)!).toBeCloseTo(5.14, 1);
    expect([color("#abc"), color("nimporte"), color("rgb(1,2,3)")]).toEqual([[170, 187, 204], null, [1, 2, 3]]);
  });
});

describe("éditeur et aperçu", () => {
  const at = (s: string) => getCompletions(s.replace("|", ""), s.indexOf("|"), "html");
  const labels = (s: string) => at(s)?.items.map((i) => i.label) ?? null;
  const apply = (s: string) => {
    const r = at(s)!;
    const { code, cursor } = applyCompletion(s.replace("|", ""), r, r.items[0]);
    return code.slice(0, cursor) + "|" + code.slice(cursor);
  };

  it("suggère selon l'endroit, jamais dans une phrase", () => {
    expect(apply("<ul|")).toBe("<ul>\n    <li>|</li>\n</ul>");
    expect(apply("<ul>\n<li>Safou</|")).toBe("<ul>\n<li>Safou</li>|");
    expect(apply("<ul>\n<li>a</li>\n</|>")).toBe("<ul>\n<li>a</li>\n</ul>|");
    expect(apply('<img src="a.png" al|>')).toBe('<img src="a.png" alt="|">');
    expect(apply("<style>\nh1 {\n  font-w|\n}")).toBe("<style>\nh1 {\n  font-weight: |;\n}");
    expect(labels("<style>h1 { display: fl|")).toEqual(["flex"]);
    expect([labels("<p>un a|</p>"), labels('<img src="a|"'), labels("<style>h|"), labels("<p>2 < 3 a|")]).toEqual([null, null, null, null]);
  });

  it("Entrée entre deux balises ouvre une ligne au milieu", () => {
    expect(smartEnter("<ul></ul>", 4, 4, "html")).toEqual({ value: "<ul>\n    \n</ul>", start: 9, end: 9 });
    expect(smartEnter("<br>", 4, 4, "html").value).toBe("<br>\n");
    expect(smartEnter("  <p>a</p>", 10, 10, "html").value).toBe("  <p>a</p>\n  ");
  });

  it("la coloration garde tout le texte, et l'échappe", () => {
    for (const m of HTML_MISSIONS) {
      const out = highlightCode(m.solution, "html");
      const plain = out.replace(/<\/?span[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
      expect(plain.replace(/^ $/gm, "")).toBe(m.solution);
    }
  });

  it("l'aperçu n'ouvre rien et ne charge rien d'ailleurs", () => {
    const doc = previewDoc('<img src="mangue.png" alt="x"><img src="http://x.y/a.png"><a href="https://x.y">a</a><a href="#b">b</a>');
    expect(doc).toContain("default-src 'none'");
    expect(doc).toContain('src="data:image/svg+xml,');
    expect(doc).not.toContain('href="https://x.y"');
    expect(doc).toContain('<a href="#b">');
    for (const m of HTML_MISSIONS) for (const [, f] of m.solution.matchAll(/src="([^"]+)"/g)) expect(IMAGES[f], f).toBeTruthy();
  });
});

describe("dans le parcours", () => {
  it("compte avec les autres parties, les chapitres s'ouvrent l'un après l'autre", () => {
    expect(allChapters().filter((c) => c.phase.id === "html").length).toBe(6);
    expect(totalExerciseCount()).toBe(144 + HTML_MISSIONS.length);
    expect(isChapterUnlocked("html-1", {})).toBe(true);
    expect(isChapterUnlocked("html-2", {})).toBe(false);
  });

  it("le serveur revérifie la page enregistrée", () => {
    const r = verifyNewCompletions({ completed: { "html-1-1": true, "html-1-2": true }, code: { "html-1-1": sol("html-1-1"), "html-1-2": "<p>rien</p>" } }, {});
    expect(r.rejected).toEqual(["html-1-2"]);
  });
});
