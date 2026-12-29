import type { OnlineAnswer } from "@/lib/glossaryOnline";
import type { ChatEvent } from "@/lib/chatLive";
import { MongoClient, type Binary, type ObjectId } from "mongodb";
import type { PreferencesData, ProgressData } from "./shape";

// Server-only: never import this from a client component (it reads MONGODB_URI).

export const MONGODB_DB = process.env.MONGODB_DB || "cami";

// One client per server process. Cached on globalThis so `next dev` hot reloads don't open a new
// connection pool on every edit. Created unconnected — the driver connects on first use, which is
// also what @auth/mongodb-adapter recommends (no unhandled rejection if the cluster is down).
const globalForMongo = globalThis as unknown as { _camiMongoClient?: MongoClient };

export function getMongoClient(): MongoClient {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI n'est pas défini (voir .env.local.example).");
  if (!globalForMongo._camiMongoClient) globalForMongo._camiMongoClient = new MongoClient(uri);
  return globalForMongo._camiMongoClient;
}

/** `users` is written by the Auth.js adapter; `role` is ours (absent = "student"). */
export type UserDoc = {
  _id: ObjectId;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  role?: "student" | "admin" | "teacher";
  classId?: ObjectId;
  /** Hash pbkdf2 du mot de passe (connexion email/password). */
  passwordHash?: string | null;
  /** Sel associé au hash. */
  passwordSalt?: string | null;
  /** Date de création du compte (connexion email/password). */
  createdAt?: Date | null;
  /** Dernier signe de vie de l'extension VS Code (voir lib/app/presence.ts). */
  vscode?: { seenAt: Date; exerciseId: string | null };
  /** Dernier signe de vie, site ou VS Code, pour l'onglet « En direct » de la classe (lib/classLive.ts). */
  live?: import("@/lib/classLive").Live;
  /** Dernière visite de chaque rubrique de la classe (`devoirs`, `annonces`, `badges`, `chat:<classe>`), pour les notifications. */
  seen?: Record<string, Date>;
  /** Notifications sur l'appareil coupées (`false`), par sorte (lib/push/kinds.ts). Absent = activée. */
  notif?: Record<string, boolean>;
  /** Dernière fois que le logiciel PC a demandé ses notifications (api/app/notifications). */
  appSeenAt?: Date;
  /** Dernier rappel « reviens coder » envoyé (lib/cloud/rappels.ts). */
  rappelAt?: Date;
};

/** One document per user, `_id` = the user's `_id`. */
export type ProgressDoc = Partial<ProgressData> & { _id: ObjectId; updatedAt: Date };
export type PreferencesDoc = Partial<PreferencesData> & { _id: ObjectId; updatedAt: Date };

/** One document per class, `_id` = class id, `code` = invitation code shared with learners. */
export type ClassMember = { userId: ObjectId; role: "teacher" | "student" };

export type ClassDoc = {
  _id: ObjectId;
  code: string;
  name: string;
  teacherId: ObjectId;
  members: ClassMember[];
  createdAt: Date;
  /** Si défini, le code d'invitation expire à cette date. */
  codeExpiresAt?: Date;
  /** Nombre maximal d'élèves autorisés (optionnel). */
  maxStudents?: number;
};

/** Un devoir assigné à une classe par un enseignant. */
export type DevoirDoc = {
  _id: ObjectId;
  classId: ObjectId;
  /** Premier exercice (les anciens devoirs n'ont que lui). */
  exerciseId: string;
  /** Devoirs riches (2026-12-14) : tous les exercices, dans l'ordre (lib/devoirs.ts). */
  exerciseIds?: string[];
  title: string;
  dueDate: Date | null;
  /** Examen (2026-12-14) : heure de début et de fin exactes. */
  startAt?: Date | null;
  endAt?: Date | null;
  createdBy: ObjectId;
  createdAt: Date;
  /** Rappel « à rendre bientôt » et alerte de retard déjà envoyés (lib/cloud/deadlines.ts). */
  remindedAt?: Date;
  lateAt?: Date;
};

/** Une soumission de devoir par un élève. */
export type DevoirSoumisDoc = {
  _id: ObjectId;
  devoirId: ObjectId;
  userId: ObjectId;
  status: "en_cours" | "termine";
  submittedAt?: Date;
  note?: string;
};

/** Une annonce publiée dans une classe. */
export type AnnonceDoc = {
  _id: ObjectId;
  classId: ObjectId;
  title: string;
  content: string;
  createdBy: ObjectId;
  createdAt: Date;
};

/** Un badge de classe décerné par un enseignant. */
export type ClassBadgeDoc = {
  _id: ObjectId;
  classId: ObjectId;
  name: string;
  description: string;
  icon: string;
  createdBy: ObjectId;
  createdAt: Date;
  /** Élèves qui ont reçu ce badge (décerné par le ou la prof), avec la date. */
  awards?: { userId: ObjectId; at: Date }[];
};

/**
 * Un message de la discussion de classe ; `replyTo` = le message auquel il répond. Avec `studentId`, c'est un
 * message privé entre cet·te élève et le ou la prof de la classe : toute lecture de la discussion commune doit
 * donc filtrer `studentId: null`.
 */
export type ClassMessageDoc = {
  _id: ObjectId;
  classId: ObjectId;
  studentId?: ObjectId | null;
  authorId: ObjectId;
  authorName: string;
  role: "student" | "teacher" | "admin";
  text: string;
  replyTo: ObjectId | null;
  createdAt: Date;
};

/** Défi de la semaine d'une classe (lib/challenge.ts) : un exercice du parcours ou `custom:<id>`. */
export type ClassChallengeDoc = {
  _id: ObjectId;
  classId: ObjectId;
  exerciseId: string;
  startAt: Date;
  endAt: Date;
  createdBy: ObjectId;
  createdAt: Date;
};

/** Code à usage unique (2 min) qui ramène un jeton d'appareil vers VS Code. `_id` = le code. */
export type AppCodeDoc = { _id: string; userId: ObjectId; expiresAt: Date };

/** Un événement de discussion en route vers les autres serveurs (lib/cloud/relay.ts), effacé après une minute. */
export type ChatEventDoc = { _id: ObjectId; from: string; at: Date; room?: string; event?: ChatEvent; except?: string | null; leave?: { userId: string; classId: string } };

/** Un commentaire de l'enseignant·e sur une ligne du code d'un élève (lib/liveNotes.ts). */
export type LiveNoteDoc = {
  _id: ObjectId;
  classId: ObjectId;
  studentId: ObjectId;
  teacherId: ObjectId;
  exerciseId: string;
  /** 0 = un mot sur tout l'exercice, pas sur une ligne. */
  line: number;
  text: string;
  createdAt: Date;
  readAt: Date | null;
  /** La réponse de l'élève (une seule), absente tant qu'il ou elle n'a pas répondu. */
  reply?: { text: string; at: Date };
};

/** Exercice écrit par un·e prof (lib/customExercise.ts). Référencé dans un devoir par `custom:<_id>`. */
export type CustomExerciseDoc = {
  _id: ObjectId;
  teacherId: ObjectId;
  title: string;
  instr: string;
  lang: "pseudo" | "python";
  starter: string;
  solution: string;
  tests: { call: string; expected: string; hidden: boolean }[];
  createdAt: Date;
  updatedAt: Date;
};

/** Le travail d'un·e élève sur un exercice de prof ; `_id` = `<exerciseId>:<studentId>`. Corrigé par le serveur. */
export type CustomSubmissionDoc = {
  _id: string;
  exerciseId: ObjectId;
  studentId: ObjectId;
  code: string;
  passed: boolean;
  passedAt: Date | null;
  attempts: number;
  pasted: boolean;
  updatedAt: Date;
};

/** Photo de profil (petite, recadrée dans le navigateur) ; `_id` = l'utilisateur. */
export type AvatarDoc = { _id: ObjectId; mime: string; data: Binary; updatedAt: Date };

/** Un appareil qui reçoit les notifications ; `_id` = empreinte de l'adresse d'envoi. */
export type PushSubDoc = { _id: string; userId: ObjectId; endpoint: string; p256dh: string; auth: string; createdAt: Date; /** Fuseau horaire de l'appareil, pour les rappels. */ tz?: string };

/** Une notification en attente pour le logiciel PC, gardée deux jours (api/app/notifications). */
export type AppNotifDoc = { _id: ObjectId; userId: ObjectId; title: string; body: string; url: string; tag: string; createdAt: Date };

/** Réglages du serveur : la paire de clés des notifications, créée toute seule au premier besoin. */
export type ServerSettingDoc = { _id: string; publicKey: string; privateKey: string };

/** Un mot cherché en ligne depuis le glossaire ; `_id` = le mot sans accents. Jamais qui l'a cherché. */
export type GlossarySearchDoc = { _id: string; word: string; count: number; last: Date; checkedAt: Date; answer: OnlineAnswer | null };

export function collections() {
  const db = getMongoClient().db(MONGODB_DB);
  return {
    users: db.collection<UserDoc>("users"),
    progress: db.collection<ProgressDoc>("progress"),
    preferences: db.collection<PreferencesDoc>("preferences"),
    classes: db.collection<ClassDoc>("classes"),
    devoirs: db.collection<DevoirDoc>("devoirs"),
    devoirsSoumis: db.collection<DevoirSoumisDoc>("devoirs_soumis"),
    annonces: db.collection<AnnonceDoc>("annonces"),
    classBadges: db.collection<ClassBadgeDoc>("class_badges"),
    appCodes: db.collection<AppCodeDoc>("app_codes"),
    liveNotes: db.collection<LiveNoteDoc>("live_notes"),
    customExercises: db.collection<CustomExerciseDoc>("custom_exercises"),
    customSubmissions: db.collection<CustomSubmissionDoc>("custom_submissions"),
    chatEvents: db.collection<ChatEventDoc>("chat_events"),
    classMessages: db.collection<ClassMessageDoc>("class_messages"),
    classChallenges: db.collection<ClassChallengeDoc>("class_challenges"),
    avatars: db.collection<AvatarDoc>("avatars"),
    pushSubs: db.collection<PushSubDoc>("push_subscriptions"),
    appNotifs: db.collection<AppNotifDoc>("app_notifs"),
    glossarySearches: db.collection<GlossarySearchDoc>("glossary_searches"),
    serverSettings: db.collection<ServerSettingDoc>("server_settings"),
  };
}
