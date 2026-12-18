// La semaine d'un professionnel avant et après KyaCode Pro (components/landing/Work.tsx). Un exemple calculé, pas une promesse :
// 35 heures, et une tâche confiée garde une part de son temps, pour la relire. Les quatre métiers sont ceux de KyaCode Pro.
export const STAGES = [
  { name: "Aujourd’hui", role: "J’exécute" },
  { name: "Bien demander", role: "Je gagne du temps" },
  { name: "Vérifier", role: "Je contrôle" },
  { name: "Construire un agent", role: "Je délègue" },
  { name: "Automatiser", role: "Je pilote" },
];
/** La part de temps gardée pour relire une tâche confiée. */
export const REVIEW = 0.3;

/** `from` : l'étape à partir de laquelle la tâche est confiée ; absent : elle reste humaine. */
export type Task = { name: string; hours: number; from?: number };
export type Job = { id: string; name: string; before: string; after: string; tasks: Task[] };
export const JOBS: Job[] = [
  { id: "admin", name: "Administration", before: "Secrétariat", after: "Coordination des opérations", tasks: [{ name: "Trier les mails", hours: 7, from: 3 }, { name: "Rédiger les courriers", hours: 6, from: 1 }, { name: "Comptes rendus", hours: 5, from: 2 }, { name: "Fixer les rendez-vous", hours: 4, from: 4 }, { name: "Organiser, décider", hours: 13 }] },
  { id: "vente", name: "Commerce", before: "Vente", after: "Responsabilité d’un portefeuille de clients", tasks: [{ name: "Répondre aux questions", hours: 8, from: 3 }, { name: "Fiches et annonces", hours: 5, from: 1 }, { name: "Préparer les devis", hours: 5, from: 2 }, { name: "Relancer", hours: 4, from: 4 }, { name: "Rencontrer les clients", hours: 13 }] },
  { id: "compta", name: "Comptabilité", before: "Saisie comptable", after: "Conseil financier", tasks: [{ name: "Saisir les factures", hours: 8, from: 4 }, { name: "Trouver les formules", hours: 3, from: 1 }, { name: "Rapprocher les comptes", hours: 6, from: 3 }, { name: "Écrire les relances", hours: 4, from: 2 }, { name: "Contrôler, conseiller", hours: 14 }] },
  { id: "rh", name: "Ressources humaines", before: "Gestion du personnel", after: "Pilotage des talents", tasks: [{ name: "Rédiger les annonces", hours: 4, from: 1 }, { name: "Résumer les entretiens", hours: 5, from: 2 }, { name: "Questions des salariés", hours: 7, from: 3 }, { name: "Planning des congés", hours: 4, from: 4 }, { name: "Recruter, écouter", hours: 15 }] },
];

/** Les heures que la personne garde sur une tâche, à une étape donnée. */
export const kept = (t: Task, stage: number): number => (t.from && stage >= t.from ? t.hours * REVIEW : t.hours);
/** Les heures libérées dans la semaine, à une étape donnée. */
export const freed = (job: Job, stage: number): number => job.tasks.reduce((s, t) => s + t.hours - kept(t, stage), 0);
