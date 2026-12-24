// Nettoyeur de données (/pro/nettoyeur) : masque ce qui est privé avant d'envoyer un texte à une intelligence artificielle,
// puis remet les vraies données dans la réponse. Pur, sur l'appareil : rien n'est envoyé ni gardé. Ce sont des règles, pas
// une certitude : ce qui ressemble à un nom sans être reconnu est rendu dans `doubts`, à relire.

export type Kind = "Nom" | "Email" | "Téléphone" | "Compte" | "Référence" | "Adresse" | "Naissance" | "Autre";
export type Found = { kind: Kind; value: string; tag: string; count: number };
export type Cleaned = { text: string; found: Found[]; doubts: string[] };

const UP = "A-ZÀ-ÖØ-Þ";
const LOW = "a-zà-öø-ÿ";
const LETTER = `${UP}${LOW}`;
/** Un mot qui commence par une majuscule : Destin, MOUKOKO, N'Guesso, Jean-Paul. */
const CAP = `[${UP}](?:[${LETTER}]|['’-](?=[${LETTER}]))+`;
const word = (body: string, flags = "g") => new RegExp(`(?<![${LETTER}\\d])(?:${body})(?![${LETTER}\\d])`, flags);

const NAME_AFTER_TITLE = new RegExp(`(?<![${LETTER}])(?:M\\.|Mr\\.?|Mme|Mlle|Monsieur|Madame|Mademoiselle|Dr\\.?|Docteur|Ma[iî]tre|Me|Papa|Maman|Tonton|Tantine)[ \\u00a0]+(${CAP}(?:[ \\u00a0]${CAP}){0,3})`, "g");
const CAP_RUN = word(`${CAP}(?:[ \\u00a0]${CAP})+`);

/** Mots à majuscule qui ne sont pas des noms de personnes : début de phrase, jours, mois, sigles courants. */
const COMMON = new Set(
  `le la les l un une des du de ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs je tu il elle on nous vous ils elles
  et ou mais donc or ni car si que qui quoi dont où quand comme pour par avec sans sous sur dans en au aux à chez vers entre depuis pendant avant après
  bonjour bonsoir merci cordialement salutations madame monsieur mademoiselle mme mlle mr docteur dr maître papa maman cher chère chers chères objet note veuillez voici voilà suite selon
  lundi mardi mercredi jeudi vendredi samedi dimanche janvier février mars avril mai juin juillet août septembre octobre novembre décembre
  fcfa cfa xaf eur tva cdi cdd rh pdf iban cni pin sms gsm ok excel word google whatsapp internet kyacode
  matin midi soir réunion livraison projet rendez-vous bureau
  directeur directrice service société entreprise ministère banque client cliente facture devis contrat commande total montant date adresse téléphone tél tel email mail nom prénom matricule compte
  écris écrivez rédige rédigez résume résumez réponds répondez traduis traduisez corrige corrigez contacter appeler rappeler envoyer relancer payer vérifier`
    .split(/\s+/),
);
const common = (w: string) => COMMON.has(w.toLowerCase().replace(/^(l|d|qu|n|s|c|j|m|t)['’]/, ""));

const RULES: { kind: Kind; re: RegExp; group?: number; keep?: (value: string, after: string) => boolean }[] = [
  { kind: "Email", re: /[\w.+%-]+@[\w-]+(?:\.[\w-]+)+/g },
  { kind: "Compte", re: /\b[A-Z]{2}\d{2}(?:[ \u00a0]?[A-Z0-9]{4}){2,7}(?:[ \u00a0]?[A-Z0-9]{1,3})?\b/g },
  // Le mot dit que c'est privé : matricule 4471, compte n° 0012-88, passeport : 12AB345.
  {
    kind: "Référence",
    group: 1,
    re: /(?<![A-Za-zÀ-ÿ])(?:matricule|passeport|identifiant|mot de passe|code secret|code pin|cni|carte d['’]identité|s[ée]curit[ée] sociale|compte(?: bancaire)?|dossier(?: médical)?|permis)[ \u00a0]*(?:n[°ºo]\.?|num[ée]ro|:|est|=)*[ \u00a0]*:?[ \u00a0]*((?=[^\s,;]*\d)[A-Za-z0-9][A-Za-z0-9./-]*(?:[ \u00a0]\d+)*)/gi,
    keep: (_v, after) => !money(after),
  },
  { kind: "Naissance", group: 1, re: /(?<![A-Za-zÀ-ÿ])n[ée]+(?:\(e\)|·e)?[ \u00a0]+le[ \u00a0]+(\d{1,2}(?:er)?(?:[/.-]\d{1,2}[/.-]\d{2,4}|[ \u00a0][A-Za-zÀ-ÿ]+[ \u00a0]\d{4}))/gi },
  { kind: "Téléphone", re: /(?<![\w.+-])(?:\+|00)\d{1,3}(?:[ \u00a0.-]?\(?\d\)?){7,12}(?!\d)/g },
  { kind: "Téléphone", re: /(?<![\w.,/+-])0[1-9](?:[ \u00a0.-]?\d){6,8}(?![\d/])/g, keep: (v, after) => !money(after) && !/^\d{2}[.-]\d{2}[.-]\d{4}$/.test(v) },
  { kind: "Compte", re: /(?<![\w.,/+-])\d(?:[ \u00a0-]?\d){9,}(?![\d/])/g, keep: (_v, after) => !money(after) },
  { kind: "Adresse", re: /(?<!\w)\d{1,4}(?:[ \u00a0]?(?:bis|ter))?,?[ \u00a0](?:rue|avenue|av\.|boulevard|bd|impasse|allée|chemin|place|route)[ \u00a0][^,;.\n]{2,50}/gi },
];
const money = (after: string) => /^[ \u00a0]*(?:f?cfa|xaf|€|euros?|francs?|\$|usd)/i.test(after);

type Span = { from: number; to: number; kind: Kind };

/** Repère les données privées. `extra` : mots ajoutés par la personne ; `spared` : ce qu'elle a choisi de laisser. */
function spans(text: string, extra: string[], spared: string[]): Span[] {
  const out: Span[] = [];
  const free = (from: number, to: number) => out.every((s) => to <= s.from || from >= s.to);
  const leave = new Set(spared);
  const add = (kind: Kind, from: number, value: string) => {
    const to = from + value.length;
    if (value.trim() && !leave.has(value) && free(from, to)) out.push({ from, to, kind });
  };
  for (const w of [...extra].sort((a, b) => b.length - a.length)) for (const m of text.matchAll(word(escape(w), "gi"))) add("Autre", m.index, m[0]);
  for (const r of RULES)
    for (const m of text.matchAll(r.re)) {
      const value = m[r.group ?? 0];
      const from = m.index + (r.group ? m[0].lastIndexOf(value) : 0);
      if (!r.keep || r.keep(value, text.slice(from + value.length))) add(r.kind, from, value);
    }
  const names = new Set<string>();
  const name = (from: number, value: string) => {
    add("Nom", from, value);
    if (!leave.has(value)) for (const part of value.split(/[ \u00a0]/)) if (part.length > 2 && !common(part) && !leave.has(part)) names.add(part);
  };
  for (const m of text.matchAll(NAME_AFTER_TITLE)) name(m.index + m[0].length - m[1].length, m[1]);
  for (const m of text.matchAll(CAP_RUN)) {
    // « Bonjour Destin Moukoko » : on retire les mots courants du début et de la fin, puis il doit rester deux mots.
    const words = [...m[0].matchAll(/[^ \u00a0]+/g)];
    while (words.length && common(words[0][0])) words.shift();
    while (words.length && common(words.at(-1)![0])) words.pop();
    if (words.length < 2) continue;
    const from = m.index + words[0].index;
    name(from, text.slice(from, m.index + words.at(-1)!.index + words.at(-1)![0].length));
  }
  // Un nom reconnu une fois est masqué partout, même seul.
  for (const n of [...names].sort((a, b) => b.length - a.length)) for (const m of text.matchAll(word(escape(n)))) add("Nom", m.index, m[0]);
  return out.sort((a, b) => a.from - b.from);
}
const escape = (s: string) => s.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function clean(text: string, extra: string[] = [], spared: string[] = []): Cleaned {
  const found = new Map<string, Found>();
  const numbers: Partial<Record<Kind, number>> = {};
  let out = "";
  let at = 0;
  for (const s of spans(text, extra.filter((w) => w.trim()), spared)) {
    const value = text.slice(s.from, s.to);
    let f = found.get(value);
    if (!f) {
      // Une étiquette déjà écrite dans le texte ne sert pas deux fois : on ne saurait plus la remplacer.
      let tag;
      do tag = `[${s.kind} ${(numbers[s.kind] = (numbers[s.kind] ?? 0) + 1)}]`;
      while (text.includes(tag));
      found.set(value, (f = { kind: s.kind, value, tag, count: 0 }));
    }
    f.count++;
    out += text.slice(at, s.from) + f.tag;
    at = s.to;
  }
  out += text.slice(at);
  return { text: out, found: [...found.values()], doubts: doubts(out, spared) };
}

/** Mots à majuscule au milieu d'une phrase, pas reconnus : peut-être un nom, une entreprise ou un lieu. */
function doubts(cleaned: string, spared: string[]): string[] {
  const seen = new Set<string>();
  for (const m of cleaned.matchAll(word(CAP))) {
    const before = cleaned.slice(0, m.index).trimEnd();
    const starts = !before || /[.!?:\n•–—-]$/.test(before) || /\n\s*$/.test(cleaned.slice(0, m.index));
    if (cleaned[m.index - 1] === "[" || starts || common(m[0]) || spared.includes(m[0])) continue;
    seen.add(m[0]);
  }
  return [...seen].slice(0, 20);
}

/** La réponse de l'intelligence artificielle, avec les vraies données à la place des étiquettes. */
export function restore(answer: string, found: Found[]): string {
  const real = new Map(found.map((f) => [f.tag.toLowerCase(), f.value]));
  return answer.replace(/\[[^\[\]\n]{1,20}\]/g, (tag) => real.get(tag.replace(/\u00a0/g, " ").toLowerCase()) ?? tag);
}
