import { ObjectId } from "mongodb";

// Une classe et sa base, en mémoire : juste ce que lisent les routes de la discussion. `calls` compte les accès à la base.
export const prof = new ObjectId();
export const junior = new ObjectId();
export const grace = new ObjectId();
export const intrus = new ObjectId();
export const classe = new ObjectId();
export const NAMES: Record<string, string> = { [prof.toHexString()]: "Mme Bénie", [junior.toHexString()]: "Junior", [grace.toHexString()]: "Grâce", [intrus.toHexString()]: "Intrus" };

type Doc = Record<string, unknown> & { _id: ObjectId };
export const db = { messages: [] as Doc[], seen: {} as Record<string, Record<string, Date>>, calls: 0, /** `chat_events` : ce que les serveurs se disent */ events: [] as Doc[], down: false, members: [junior, grace] };

const same = (a: unknown, b: unknown) => (b instanceof ObjectId ? b.equals(a as ObjectId) : (a ?? null) === (b ?? null));
const match = (d: Doc, f: Record<string, unknown>) =>
  Object.entries(f).every(([k, v]) => {
    const many = v && typeof v === "object" && "$in" in v ? (v.$in as ObjectId[]) : null;
    return many ? many.some((x) => same(d[k], x)) : same(d[k], v);
  });

const tables = {
  chatEvents: {
    updateOne: async (f: { _id: ObjectId }, u: { $set: object }) => void db.events.push({ ...f, ...u.$set, at: new Date() }),
    deleteMany: async () => {},
    find: (f: { from: { $ne: string } }) => {
      const cursor = { sort: () => cursor, limit: () => cursor, toArray: async () => { if (db.down) throw new Error("panne"); return db.events.filter((e) => e.from !== f.from.$ne); } };
      return cursor;
    },
  },
  classes: {
    findOne: async (f: { _id: ObjectId }) => (f._id.equals(classe) ? { _id: classe, name: "Seconde B", teacherId: prof, members: db.members.map((userId) => ({ userId, role: "student" })) } : null),
    updateOne: async (_: unknown, u: { $pull: { members: { userId: ObjectId } } }) => void (db.members = db.members.filter((m) => !m.equals(u.$pull.members.userId))),
  },
  users: {
    findOne: async (f: { _id: ObjectId }) => ({ _id: f._id, role: f._id.equals(prof) ? "teacher" : "student", name: NAMES[f._id.toHexString()], seen: db.seen[f._id.toHexString()] }),
    updateOne: async (f: { _id: ObjectId }, u: { $set?: Record<string, Date> }) => {
      for (const [k, v] of Object.entries(u.$set ?? {})) (db.seen[f._id.toHexString()] ??= {})[k.replace("seen.", "")] = v;
    },
  },
  preferences: { findOne: async () => null },
  classMessages: {
    find: (f: Record<string, unknown>) => {
      const out = db.messages.filter((d) => match(d, f)).reverse(); // du plus récent au plus ancien
      const cursor = { sort: () => cursor, limit: (n: number) => ({ toArray: async () => out.slice(0, n) }), toArray: async () => out };
      return cursor;
    },
    findOne: async (f: Record<string, unknown>) => db.messages.find((d) => match(d, f)) ?? null,
    insertOne: async (d: Doc) => void db.messages.push(d),
    deleteOne: async (f: Record<string, unknown>) => void (db.messages = db.messages.filter((d) => !match(d, f))),
  },
};

/** Remplace `collections()`. */
export const collections = () =>
  new Proxy(tables, {
    get: (t, name: keyof typeof tables) =>
      new Proxy(t[name], {
        get: (table, op: string) => {
          db.calls++;
          return (table as Record<string, unknown>)[op];
        },
      }),
  });
