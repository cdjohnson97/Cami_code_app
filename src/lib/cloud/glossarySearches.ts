import { fold, hasWord } from "@/lib/glossary";
import { searchOnline, type OnlineAnswer } from "@/lib/glossaryOnline";
import { cloudEnabled } from "./config";
import { collections } from "./mongo";

/** Une réponse est gardée une semaine : la même question ne repart pas vers Vikidia ou Wikipédia. */
const FRESH = 7 * 86_400_000;
/** Un mot que plus personne ne cherche est oublié après trois mois. */
const FORGET = 90 * 86_400_000;
const MAX_WORDS = 3000;

/**
 * La définition en ligne d'un mot absent du glossaire. La base garde le mot, combien de fois il a été cherché et la réponse, jamais qui l'a
 * cherché. Une base en panne n'empêche pas de répondre.
 */
export async function lookup(q: string, now = new Date()): Promise<OnlineAnswer | null> {
  const id = fold(q);
  const table = cloudEnabled ? collections().glossarySearches : null;
  const known = await table?.findOne({ _id: id }).catch(() => null);
  if (table && known) {
    await table.updateOne({ _id: id }, { $inc: { count: 1 }, $set: { last: now } }).catch(() => {});
    if (now.getTime() - known.checkedAt.getTime() < FRESH) return known.answer;
  }
  const answer = await searchOnline(q);
  if (table) {
    const save = async () => {
      if (known) return void (await table.updateOne({ _id: id }, { $set: { answer, checkedAt: now } }));
      if (hasWord(q)) return;
      await table.deleteMany({ last: { $lt: new Date(now.getTime() - FORGET) } });
      if ((await table.estimatedDocumentCount()) < MAX_WORDS) await table.updateOne({ _id: id }, { $set: { word: q, answer, checkedAt: now, last: now }, $inc: { count: 1 } }, { upsert: true });
    };
    await save().catch(() => {});
  }
  return answer;
}

/** Les mots les plus demandés qui ne sont pas (encore) dans le glossaire. */
export async function mostWanted(limit = 12) {
  const list = await collections().glossarySearches.find({}, { projection: { word: 1, count: 1, "answer.source": 1 } }).sort({ count: -1, last: -1 }).limit(limit * 4).toArray();
  return list.filter((s) => !hasWord(s.word)).slice(0, limit).map((s) => ({ word: s.word, count: s.count, source: s.answer?.source ?? null }));
}
