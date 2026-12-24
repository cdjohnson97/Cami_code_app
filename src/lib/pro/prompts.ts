// Atelier de consignes (/pro/consignes) : quatre cases, une demande prête à copier, et une bibliothèque personnelle.
// Gardée dans `code["pro-outil-consignes"]`, donc sur le compte de la personne (20 000 signes au plus par entrée).

export const PROMPTS_KEY = "pro-outil-consignes";
export const FIELDS = [
  { id: "but", label: "Le but", hint: "Ce que vous voulez obtenir, avec un verbe.", example: "Écrire un mail pour prévenir une cliente que sa livraison a du retard." },
  { id: "contexte", label: "Le contexte", hint: "Pour qui, dans quelle situation, avec quelles informations.", example: "La livraison prévue mardi arrivera vendredi matin. La cliente a déjà appelé deux fois." },
  { id: "format", label: "La forme", hint: "Longueur, ton, présentation.", example: "Six phrases au plus, ton poli et direct, avec un objet de mail." },
  { id: "limites", label: "Les limites", hint: "Ce qu’il ne faut pas faire ou inventer.", example: "Ne promets pas de remboursement. N’invente aucune date." },
] as const;
export type FieldId = (typeof FIELDS)[number]["id"];
export type Draft = Record<FieldId, string> & { ask: boolean };
export type Saved = Draft & { id: string; name: string };

export const MAX_FIELD = 1200;
export const MAX_NAME = 60;
/** La place totale, un peu sous la limite du serveur. */
export const MAX_LIBRARY = 19_000;
export const EMPTY: Draft = { but: "", contexte: "", format: "", limites: "", ask: true };

export const MODELS: (Draft & { name: string })[] = [
  { name: "Répondre à un mail difficile", but: "Écrire une réponse à un mail mécontent.", contexte: "Le client se plaint de [le problème]. Ce que nous pouvons proposer : [votre solution].", format: "Huit phrases au plus, ton calme et respectueux, une solution claire à la fin.", limites: "Ne promets rien d’autre que ma solution. N’accuse personne.", ask: true },
  { name: "Faire un compte rendu", but: "Transformer mes notes de réunion en compte rendu.", contexte: "Réunion du [date] sur [sujet]. Mes notes : [collez vos notes].", format: "Trois parties : décisions, actions avec la personne et la date, questions ouvertes.", limites: "N’ajoute rien qui ne soit pas dans mes notes. Écris « à préciser » s’il manque une information.", ask: false },
  { name: "Résumer un document", but: "Résumer un document pour une personne pressée.", contexte: "La personne doit décider si [la décision]. Le document : [collez le texte].", format: "Cinq points au plus, puis une phrase qui dit ce qu’il faut décider.", limites: "Donne le passage du document qui justifie chaque point. N’invente aucun chiffre.", ask: false },
  { name: "Préparer une réunion", but: "Préparer l’ordre du jour d’une réunion.", contexte: "Réunion de [durée] avec [les personnes]. Le résultat attendu : [résultat].", format: "Un tableau : sujet, durée, personne qui présente, décision à prendre.", limites: "Ne dépasse pas la durée totale. Garde dix minutes pour la fin.", ask: true },
  { name: "Relire et améliorer un texte", but: "Corriger et rendre plus clair un texte.", contexte: "Ce texte s’adresse à [les lecteurs]. Le texte : [collez le texte].", format: "D’abord la version corrigée, puis la liste des changements importants.", limites: "Garde mes idées et mon ton. Ne change ni les noms ni les chiffres.", ask: false },
];

const tidy = (s: string) => s.trim().replace(/\n{3,}/g, "\n\n");

/** La demande complète. Une case vide n'y figure pas. */
export function buildPrompt(d: Draft): string {
  const names: Record<FieldId, string> = { but: "But", contexte: "Contexte", format: "Forme attendue", limites: "Limites" };
  const parts = FIELDS.filter((f) => d[f.id].trim()).map((f) => `${names[f.id]} : ${tidy(d[f.id])}`);
  if (parts.length && d.ask) parts.push("S’il te manque une information importante, pose-moi tes questions avant de répondre.");
  return parts.join("\n\n");
}

/** Les cases qu'il vaudrait la peine de remplir. */
export const missing = (d: Draft) => FIELDS.filter((f) => !d[f.id].trim());

export function readLibrary(raw: string | undefined): Saved[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(list)) return [];
    return list.flatMap((x) => {
      if (!x || typeof x !== "object" || typeof x.id !== "string" || typeof x.name !== "string") return [];
      const text = (k: FieldId) => (typeof x[k] === "string" ? x[k].slice(0, MAX_FIELD) : "");
      return [{ id: x.id, name: x.name.slice(0, MAX_NAME), but: text("but"), contexte: text("contexte"), format: text("format"), limites: text("limites"), ask: x.ask === true }];
    });
  } catch {
    return [];
  }
}

/** La bibliothèque avec cette consigne en tête (même nom : remplacée), ou null si elle ne tient plus. */
export function withSaved(list: Saved[], entry: Saved): string | null {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const raw = JSON.stringify([entry, ...list.filter((s) => s.id !== entry.id && !same(s.name, entry.name))]);
  return raw.length <= MAX_LIBRARY ? raw : null;
}
