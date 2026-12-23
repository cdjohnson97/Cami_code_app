/**
 * Les index de la base KyaCode, et de quoi les montrer, les créer ou les retirer (lancé par `scripts/index-base.mjs`).
 * Aucun n'est « unique » : créer un index ne peut donc pas échouer à cause d'un doublon déjà présent.
 * Une nouvelle recherche fréquente sur autre chose que `_id` ? Ajoute son index ici.
 */
export const INDEXES = [
  { table: "users", key: { email: 1 }, sert: "se connecter" },
  { table: "accounts", key: { provider: 1, providerAccountId: 1 }, sert: "se connecter avec Google" },
  { table: "classes", key: { code: 1 }, sert: "rejoindre une classe avec son code" },
  { table: "classes", key: { teacherId: 1 }, sert: "le tableau de bord du prof" },
  { table: "classes", key: { "members.userId": 1 }, sert: "retrouver les classes d'une personne" },
  { table: "class_messages", key: { classId: 1, studentId: 1, createdAt: -1 }, sert: "les discussions et les messages privés" },
  { table: "live_notes", key: { studentId: 1, createdAt: -1 }, sert: "les commentaires reçus par un élève (toutes les 30 s)" },
  { table: "live_notes", key: { teacherId: 1, readAt: -1 }, sert: "les commentaires lus, côté prof" },
  { table: "devoirs", key: { classId: 1, createdAt: -1 }, sert: "les devoirs d'une classe" },
  { table: "devoirs", key: { exerciseIds: 1 }, sert: "savoir où un exercice est donné" },
  { table: "devoirs", key: { dueDate: 1 }, sert: "les rappels de retard" },
  { table: "annonces", key: { classId: 1, createdAt: -1 }, sert: "les annonces d'une classe" },
  { table: "class_badges", key: { classId: 1, createdAt: -1 }, sert: "les badges d'une classe" },
  { table: "class_challenges", key: { classId: 1, startAt: -1 }, sert: "le défi de la semaine" },
  { table: "custom_exercises", key: { teacherId: 1, updatedAt: -1 }, sert: "les exercices écrits par un prof" },
  { table: "custom_submissions", key: { exerciseId: 1, studentId: 1 }, sert: "« Qui l'a fait ? »" },
  { table: "push_subscriptions", key: { userId: 1 }, sert: "envoyer une notification" },
  { table: "app_notifs", key: { userId: 1, createdAt: 1 }, sert: "les notifications du logiciel PC" },
];

/** Nos index portent tous ce préfixe : « retirer » ne touche jamais à ceux de quelqu'un d'autre. */
const PREFIX = "kya_";
export const nameOf = (i) => PREFIX + Object.keys(i.key).join("_").replaceAll(".", "_");
const sameKey = (a, b) => JSON.stringify(Object.entries(a)) === JSON.stringify(Object.entries(b));

/** Les index déjà là, table par table. Une table qui n'existe pas encore n'en a aucun. */
async function existing(db, table) {
  try {
    return await db.collection(table).indexes();
  } catch (e) {
    if (e?.code === 26) return []; // NamespaceNotFound
    throw e;
  }
}

/**
 * `mode` : "voir" (lit seulement), "creer" ou "retirer". Renvoie une ligne par index, avec son état :
 * present, manque, cree, retire ou absent.
 */
export async function run(db, mode) {
  const out = [];
  for (const i of INDEXES) {
    const name = nameOf(i);
    const there = await existing(db, i.table);
    let etat;
    if (mode === "retirer") {
      const mine = there.some((x) => x.name === name);
      if (mine) await db.collection(i.table).dropIndex(name);
      etat = mine ? "retire" : "absent";
    } else if (there.some((x) => sameKey(x.key, i.key))) etat = "present";
    else if (mode === "creer") {
      await db.collection(i.table).createIndex(i.key, { name });
      etat = "cree";
    } else etat = "manque";
    out.push({ ...i, name, etat });
  }
  return out;
}
