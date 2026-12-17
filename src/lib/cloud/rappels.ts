import type { ObjectId } from "mongodb";
import { collections } from "./mongo";
import { later, sendPush } from "./push";
import { dernierJour, HEURE_RAPPEL, messageRappel, rappelDu } from "@/lib/rappels";

// « Reviens coder » pour les navigateurs et téléphones inscrits aux notifications (le logiciel PC a ses propres rappels). Comme
// checkDeadlines, pas de tâche sur l'hébergeur : api/rappels est appelée chaque heure par .github/workflows/rappels.yml, ce
// qui réveille aussi le serveur s'il dort. Au plus un rappel par jour et par élève (`rappelAt`, posé avant l'envoi).

const EVERY = 5 * 60_000;
const TZ = "Africa/Brazzaville"; // inscrits avant que l'appareil donne son fuseau
let last = 0;

export function checkRappels() {
  if (Date.now() - last < EVERY) return;
  last = Date.now();
  later(() => sweepRappels(Date.now()));
}

export async function sweepRappels(now: number): Promise<number> {
  const { users, pushSubs, preferences, progress } = collections();
  const subs = await pushSubs.find({}, { projection: { userId: 1, tz: 1 } }).toArray();
  const tzOf = new Map(subs.map((s) => [s.userId.toHexString(), s.tz ?? TZ]));
  const ids = [...new Map(subs.map((s) => [s.userId.toHexString(), s.userId])).values()];
  if (!ids.length) return 0;
  const recent = new Date(now - 20 * 3_600_000);
  const libre = { $or: [{ rappelAt: { $exists: false } }, { rappelAt: { $lt: recent } }] };
  const [us, prefs, progs] = await Promise.all([
    users.find({ _id: { $in: ids }, role: { $nin: ["teacher", "admin"] }, ...libre }, { projection: { live: 1, vscode: 1 } }).toArray(),
    preferences.find({ _id: { $in: ids } }, { projection: { name: 1, gender: 1, rappelHeure: 1 } }).toArray(),
    progress.find({ _id: { $in: ids } }, { projection: { lastVisitDay: 1, lastPlace: 1 } }).toArray(),
  ]);
  const by = <T extends { _id: ObjectId }>(docs: T[]) => new Map(docs.map((d) => [d._id.toHexString(), d]));
  const prefOf = by(prefs);
  const progOf = by(progs);
  let sent = 0;
  for (const u of us) {
    const id = u._id.toHexString();
    const tz = tzOf.get(id);
    const pref = prefOf.get(id);
    const prog = progOf.get(id);
    const heure = pref?.rappelHeure === undefined ? HEURE_RAPPEL : pref.rappelHeure;
    const jours = rappelDu(dernierJour(prog?.lastVisitDay, [prog?.lastPlace?.at, u.live?.seenAt, u.vscode?.seenAt.getTime()], tz), heure, now, tz);
    if (jours === null) continue;
    const full = await progress.findOne({ _id: u._id }, { projection: { completed: 1, code: 1, lastPlace: 1, streak: 1 } });
    const msg = messageRappel(jours, { completed: full?.completed ?? {}, code: full?.code ?? {}, lastPlace: full?.lastPlace ?? null, streak: full?.streak ?? 0, name: pref?.name || null, gender: pref?.gender ?? null });
    if (!msg) continue;
    const claim = await users.updateOne({ _id: u._id, ...libre }, { $set: { rappelAt: new Date(now) } });
    if (!claim.modifiedCount) continue;
    await sendPush([u._id], "coder", { ...msg, tag: "coder" });
    sent++;
  }
  return sent;
}
