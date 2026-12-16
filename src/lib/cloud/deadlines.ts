import { ObjectId } from "mongodb";
import { collections } from "./mongo";
import { later, sendPush } from "./push";
import { studentIds, studentRows } from "./suivi";
import { devoirDeadline } from "@/lib/devoirs";

// Rappels et retards : « à rendre bientôt » (moins de 24 h avant) à l'élève, puis l'alerte de retard à l'élève et au ou à
// la prof. Pas de tâche programmée sur l'hébergeur : on regarde au plus toutes les 5 minutes, quand quelqu'un utilise
// l'appli. Chaque alerte part une seule fois (champ posé dans le devoir avant l'envoi).

const EVERY = 5 * 60_000;
const DAY = 86_400_000;
let last = 0;

export function checkDeadlines() {
  if (Date.now() - last < EVERY) return;
  last = Date.now();
  later(sweep);
}

async function sweep() {
  const now = Date.now();
  const { devoirs, classes } = collections();
  const docs = await devoirs.find({ dueDate: { $gt: new Date(now - 2 * DAY), $lt: new Date(now + 2 * DAY) }, lateAt: { $exists: false } }).limit(100).toArray();
  for (const d of docs) {
    const end = devoirDeadline(d.dueDate?.getTime() ?? null, d.endAt?.getTime() ?? null);
    if (end === null || now - end > DAY) continue;
    const late = now > end;
    if (!late && (end - now > DAY || d.remindedAt)) continue;
    const field = late ? "lateAt" : "remindedAt";
    const claim = await devoirs.updateOne({ _id: d._id, [field]: { $exists: false } }, { $set: { [field]: new Date() } });
    const cls = claim.modifiedCount ? await classes.findOne({ _id: d.classId }) : null;
    if (!cls) continue;
    const missing = (await studentRows(studentIds(cls), d)).filter((r) => r.state !== "done");
    if (!missing.length) continue;
    const tag = `devoir:${d._id.toHexString()}`;
    const url = d.endAt ? "/eleve/examens" : "/eleve/devoirs";
    await sendPush(missing.map((m) => new ObjectId(m.id)), "retards", late ? { title: "Devoir en retard", body: `« ${d.title} » n’est pas fini. Tu peux encore le faire.`, url, tag } : { title: "À rendre bientôt", body: `« ${d.title} » : il te reste moins d’un jour.`, url, tag });
    if (late)
      await sendPush([cls.teacherId], "retards", {
        title: `${missing.length} retard${missing.length > 1 ? "s" : ""} : ${d.title}`,
        body: `${missing.slice(0, 5).map((m) => m.name).join(", ")}${missing.length > 5 ? "…" : ""} (${cls.name})`,
        url: `/enseignant/classes/${cls._id.toHexString()}?onglet=devoirs`,
        tag,
      });
  }
}
