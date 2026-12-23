#!/usr/bin/env node
/**
 * Les index de la base (vitesse des recherches). Ne lit, ne change et n'efface aucune donnée.
 *   npm run index:voir      montre ce qui manque, ne change rien
 *   npm run index:creer     crée ceux qui manquent (sans danger si on la relance)
 *   npm run index:retirer   enlève ceux créés par cette commande
 * Base visée : MONGODB_URI et MONGODB_DB, du terminal s'ils y sont, sinon de `.env.local`.
 */
import { existsSync } from "node:fs";
import { MongoClient } from "mongodb";
import { run } from "./index-liste.mjs";

const mode = process.argv[2];
if (!["voir", "creer", "retirer"].includes(mode)) {
  console.log("Utilise : npm run index:voir, npm run index:creer ou npm run index:retirer");
  process.exit(1);
}
if (existsSync(".env.local")) process.loadEnvFile(".env.local"); // garde les variables déjà dans le terminal
const uri = process.env.MONGODB_URI;
if (!uri) {
  console.log("MONGODB_URI manque (voir .env.local).");
  process.exit(1);
}

const LABEL = { present: "✓ déjà là ", manque: "· manque   ", cree: "+ créé     ", retire: "- retiré   ", absent: "  absent   " };
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
try {
  const db = client.db(process.env.MONGODB_DB || "cami");
  // Le serveur et la base, jamais l'identifiant ni le mot de passe.
  console.log(`\nServeur : ${client.options.srvHost ?? client.options.hosts.map(String).join(", ")}\nBase    : ${db.databaseName}\n`);
  const rows = await run(db, mode);
  for (const r of rows) console.log(`  ${LABEL[r.etat]} ${r.table.padEnd(19)} ${r.sert}`);
  const n = (etat) => rows.filter((r) => r.etat === etat).length;
  console.log(mode === "voir" ? `\n${n("manque")} à créer, ${n("present")} déjà là. Rien n'a été changé.\n` : mode === "creer" ? `\n${n("cree")} créés, ${n("present")} déjà là.\n` : `\n${n("retire")} retirés.\n`);
} catch (e) {
  console.log(`\nÉCHEC : ${e instanceof Error ? e.message : e}\nTu peux relancer la commande : elle reprend où elle s'est arrêtée.\n`);
  process.exitCode = 1;
} finally {
  await client.close().catch(() => {});
}
