import { expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { completedCount, flatChapters, totalExerciseCount } from "@/lib/progress";

// « Progression % » du CSV : sur tout le parcours (avant : 3 exercices réussis pouvaient donner 100 %).
const prof = new ObjectId();
const eleve = new ObjectId();
const three = Object.fromEntries(flatChapters().flatMap((c) => c.chapter.exercises).slice(0, 3).map((e) => [e.id, true]));
const all = (docs: unknown[]) => ({ find: () => ({ toArray: async () => docs }) });
vi.mock("@/lib/app/requestUser", () => ({ currentUserId: async () => prof.toHexString() }));
vi.mock("@/lib/cloud/config", () => ({ cloudEnabled: true }));
vi.mock("@/lib/cloud/mongo", () => ({
  collections: () => ({
    classes: { findOne: async () => ({ code: "ABC234", teacherId: prof, members: [{ userId: eleve, role: "student" }] }) },
    users: { findOne: async () => ({ role: "teacher" }), ...all([{ _id: eleve, name: "Junior", email: "j@exemple.test" }]) },
    preferences: all([]),
    progress: all([{ _id: eleve, completed: { ...three, "pro-inconnu": true }, streak: 2 }]),
  }),
}));

it("trois exercices réussis ne font pas 100 %", async () => {
  const { GET } = await import("@/app/api/export/classes/[id]/route");
  const id = new ObjectId().toHexString();
  const csv = await (await GET(new Request("http://x"), { params: Promise.resolve({ id }) })).text();
  const pct = Math.round((3 / totalExerciseCount()) * 100);
  expect(completedCount(three)).toBe(3);
  expect(pct).toBeLessThan(5);
  expect(csv.split("\n")[1]).toBe(`"Junior","j@exemple.test","",3,${pct},2,""`);
});
