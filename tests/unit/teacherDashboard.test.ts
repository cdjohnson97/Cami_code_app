import { describe, expect, it } from "vitest";
import { activityFeed, dailyCounts, filterFeed, helpOf, liveSplit, pickClass, teacherNotifications, type DashStudent, type Dashboard } from "@/lib/teacherDashboard";

const DAY = 86_400_000;
const now = new Date(2026, 11, 14, 15, 0).getTime(); // 14 déc. 2026, 15 h (heure locale)
const card = (state: "stuck" | "active" | "idle" | "never") => ({ id: "", name: "", state, seenAt: null, via: null, exerciseId: null, exerciseTitle: null, chapterTitle: null, since: null, fails: 0, done: false });
const st = (id: string, name: string, classIds: string[], state: "stuck" | "active" | "idle" | "never", pct = 0): DashStudent => ({
  id, name, classIds, pct, done: 0, card: { ...card(state), id, name },
});

const dash: Dashboard = {
  now,
  classes: [{ id: "A", name: "5e A", code: "AAA111" }, { id: "B", name: "5e B", code: "BBB222" }],
  students: [st("1", "Grâce", ["A"], "stuck", 40), st("2", "Junior", ["A"], "active", 10), st("3", "Bénie", ["B"], "idle", 80), st("4", "Destin", ["B"], "never")],
  recent: [
    { at: now - 1000, studentId: "1", exerciseId: "e1", title: "Ex 1", help: "paste" },
    { at: now - 2 * DAY, studentId: "3", exerciseId: "e2", title: "Ex 2" },
    { at: now - 20 * DAY, studentId: "3", exerciseId: "e3", title: "Ex 3" },
  ],
  reads: [{ at: now - 500, studentId: "2", text: "Regarde la ligne 3" }],
  hardest: { all: [], A: [], B: [] },
  devoirs: [],
};

describe("tableau de bord enseignant", () => {
  it("filtre une classe : élèves, réussites et lectures de cette classe seulement", () => {
    const a = pickClass(dash, "A");
    expect(a.students.map((s) => s.name)).toEqual(["Grâce", "Junior"]);
    expect(a.recent.map((r) => r.exerciseId)).toEqual(["e1"]);
    expect(a.reads).toHaveLength(1);
    expect(pickClass(dash, "B").reads).toHaveLength(0);
    expect(pickClass(dash, null).students).toHaveLength(4);
  });

  it("compte les réussites par jour (heure locale), sur 14 jours, du plus ancien au plus récent", () => {
    const days = dailyCounts(dash.recent, now, 14);
    expect(days).toHaveLength(14);
    expect(days[13]).toMatchObject({ count: 1 });
    expect(days[11]).toMatchObject({ count: 1 });
    expect(days.reduce((n, d) => n + d.count, 0)).toBe(2);
    expect(new Date(days[13].start).getDate()).toBe(14);
    expect(new Date(days[0].start).getDate()).toBe(1);
  });

  it("répartit les élèves : bloqués, actifs, inactifs, jamais vus", () => {
    expect(liveSplit(dash.students)).toEqual({ stuck: 1, active: 1, idle: 1, never: 1 });
  });

  it("fil d'activité : le plus récent d'abord, avec la classe, et filtrable par jour", () => {
    const feed = activityFeed(dash, dash.recent, dash.reads, 10);
    expect(feed.map((f) => f.kind)).toEqual(["read", "pass", "pass", "pass"]);
    expect(feed[1]).toMatchObject({ studentName: "Grâce", className: "5e A", text: "Ex 1" });
    const day = dailyCounts(dash.recent, now, 14)[11];
    expect(activityFeed(dash, dash.recent, dash.reads, 10, day).map((f) => f.text)).toEqual(["Ex 2"]);
  });

  it("dit si une réussite a été aidée : solution, copier-coller, ou les deux", () => {
    expect(helpOf({ usedSolution: { a: true }, usedPaste: {} }, "a")).toBe("solution");
    expect(helpOf({ usedPaste: { a: true } }, "a")).toBe("paste");
    expect(helpOf({ usedSolution: { a: true }, usedPaste: { a: true } }, "a")).toBe("both");
    expect(helpOf({}, "a")).toBeNull();
  });

  it("le fil garde l'aide, et se filtre par type et par élève (sans accents)", () => {
    const feed = activityFeed(dash, dash.recent, dash.reads, 100);
    expect(feed[0]).toMatchObject({ kind: "read" });
    expect(feed.find((f) => f.kind === "pass" && f.studentId === "1")).toMatchObject({ help: "paste", exerciseId: "e1" });
    expect(filterFeed(feed, "helped", "").map((f) => f.studentId)).toEqual(["1"]);
    expect(filterFeed(feed, "reads", "").map((f) => f.kind)).toEqual(["read"]);
    expect(filterFeed(feed, "passes", "").length).toBe(3);
    expect(filterFeed(feed, "all", "grace").map((f) => f.studentName)).toEqual(["Grâce"]);
  });
});

describe("notifications de l'accueil enseignant", () => {
  const d: Dashboard = {
    ...dash,
    finished: [{ devoirId: "d1", title: "Les variables", classId: "B", studentId: "3", at: now - 3 * 60_000 }],
    chat: [
      { classId: "A", unread: 2, last: { author: "Junior", text: "Comment on fait la boucle ?", at: now - 60_000 } },
      { classId: "B", unread: 0, last: null },
    ],
  };
  it("élève bloqué·e en tête, puis messages et devoir terminé, du plus récent au plus ancien", () => {
    const n = teacherNotifications(d, null);
    expect(n.map((x) => x.kind)).toEqual(["stuck", "chat", "finished"]);
    expect(n.find((x) => x.kind === "finished")!.text).toBe("Bénie a terminé le devoir « Les variables ».");
    expect(n.find((x) => x.kind === "chat")!.text).toContain("2 nouveaux messages");
  });
  it("garde la même clé d'une lecture à l'autre, sauf pour un nouveau message", () => {
    const keys = (x: Dashboard) => teacherNotifications(x, null).map((n) => n.key);
    const later: Dashboard = { ...d, now: now + 60_000, students: d.students.map((s) => ({ ...s, card: { ...s.card, seenAt: now + 60_000, fails: 12 } })) };
    expect(keys(later).sort()).toEqual(keys(d).sort());
    expect(new Set(keys(d)).size).toBe(3);
    const chat = { ...d, chat: d.chat!.map((c) => ({ ...c, last: c.last && { ...c.last, at: c.last.at + 1 } })) };
    expect(keys(chat).filter((x) => !keys(d).includes(x))).toHaveLength(1);
  });
  it("suit le filtre de classe", () => {
    expect(teacherNotifications(d, "B").map((x) => x.kind)).toEqual(["finished"]);
    expect(teacherNotifications(d, "A").map((x) => x.kind).sort()).toEqual(["chat", "stuck"]);
  });
});

