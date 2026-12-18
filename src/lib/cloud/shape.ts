import type { AppState } from "@/lib/types";
import { isLook, isSwatches } from "@/lib/kyaLook";
import { isMishkaLook } from "@/lib/mishka";
import { isHeureRappel } from "@/lib/rappels";

// What follows the account across devices, split into the two MongoDB documents kept per user.
// Anything not listed here stays on the device only (route, animations, sidebarCollapsed…).

/** Learning progress → collection `progress`. */
export const PROGRESS_KEYS = [
  "completed",
  "code",
  "passAttempts",
  "failedAttempts",
  "usedSolution",
  "usedPaste",
  "earnedBadges",
  "streak",
  "bestStreak",
  "lastVisitDay",
  "storySeen",
  "sandboxCode",
  "completionDate",
  "pasteTimes",
  "completedAt",
  "lastPlace",
] as const satisfies readonly (keyof AppState)[];

/** How the app looks and talks to the learner → collection `preferences`. */
export const PREFERENCE_KEYS = [
  "name",
  "gender",
  "nameAsked",
  "theme",
  "soundOn",
  "kyaLook",
  "kyaSwatches",
  "mishkaOn",
  "rappelHeure",
  "mishkaLook",
  "sandboxLang",
  "classId",
  "lastName",
  "country",
  "profileDone",
  "espace",
] as const satisfies readonly (keyof AppState)[];

export type ProgressData = Pick<AppState, (typeof PROGRESS_KEYS)[number]>;
export type PreferencesData = Pick<AppState, (typeof PREFERENCE_KEYS)[number]>;

function pick<K extends keyof AppState>(state: AppState, keys: readonly K[]): Pick<AppState, K> {
  const out = {} as Pick<AppState, K>;
  for (const key of keys) out[key] = state[key];
  return out;
}

export const pickProgress = (state: AppState): ProgressData => pick(state, PROGRESS_KEYS);
export const pickPreferences = (state: AppState): PreferencesData => pick(state, PREFERENCE_KEYS);

const trueKeys = (...maps: (Record<string, boolean> | undefined)[]) => {
  const out: Record<string, boolean> = {};
  for (const m of maps) for (const [k, v] of Object.entries(m ?? {})) if (v) out[k] = true;
  return out;
};

/**
 * Progress after sign-in = this device's progress MERGED with the account's — never one
 * overwriting the other. Signing in is required after the first chapter, so a learner typically
 * arrives with local progress; replacing it with the account's (possibly emptier) copy would
 * silently erase work. Rules: anything passed / earned / seen on either side is kept; the
 * account's saved code wins per exercise; streak comes from the most recent visit; best streak
 * is the max; completion date is the earliest.
 */
function earliest(a: Record<string, number> = {}, b: Record<string, number> = {}): Record<string, number> {
  const out = { ...a };
  for (const [k, t] of Object.entries(b)) out[k] = k in out ? Math.min(out[k], t) : t;
  return out;
}

export function mergeProgress(local: ProgressData, remote: Partial<ProgressData>): ProgressData {
  const localIsNewer = (local.lastVisitDay ?? "") > (remote.lastVisitDay ?? "");
  const dates = [local.completionDate, remote.completionDate].filter((d): d is string => !!d).sort();
  return {
    completed: trueKeys(remote.completed, local.completed),
    earnedBadges: trueKeys(remote.earnedBadges, local.earnedBadges),
    storySeen: trueKeys(remote.storySeen, local.storySeen),
    usedSolution: trueKeys(remote.usedSolution, local.usedSolution),
    usedPaste: trueKeys(remote.usedPaste, local.usedPaste),
    code: { ...local.code, ...remote.code },
    sandboxCode: { ...local.sandboxCode, ...remote.sandboxCode },
    passAttempts: { ...local.passAttempts, ...remote.passAttempts },
    failedAttempts: { ...local.failedAttempts, ...remote.failedAttempts },
    streak: localIsNewer ? local.streak : remote.streak ?? local.streak,
    lastVisitDay: localIsNewer ? local.lastVisitDay : remote.lastVisitDay ?? local.lastVisitDay,
    bestStreak: Math.max(local.bestStreak, remote.bestStreak ?? 0),
    completionDate: dates[0] ?? null,
    // pastes from both sides (the 24 h limit counts them all), the 50 latest
    pasteTimes: [...new Set([...(local.pasteTimes ?? []), ...(remote.pasteTimes ?? [])])].sort((a, b) => a - b).slice(-50),
    // the first time each exercise was passed, on either side
    completedAt: earliest(local.completedAt, remote.completedAt),
    // the most recent place, on either side
    lastPlace: (remote.lastPlace?.at ?? -1) > (local.lastPlace?.at ?? -1) ? remote.lastPlace ?? null : local.lastPlace ?? null,
  };
}

// ---------------------------------------------------------------------------------------------
// Server-side validation of what a client sends. The API never stores a field it doesn't know,
// nor a value of the wrong type — the payload goes straight into MongoDB, so this is the only
// thing standing between a hand-crafted request and the database.
// ---------------------------------------------------------------------------------------------

type Check = (v: unknown) => boolean;

const MAX_CODE_LENGTH = 20_000;

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
// MongoDB treats "." and a leading "$" specially in field names — exercise ids never contain them.
const isSafeKey = (k: string) => k.length > 0 && k.length <= 64 && !k.includes(".") && !k.startsWith("$");

const isBool: Check = (v) => typeof v === "boolean";
const isCount: Check = (v) => typeof v === "number" && Number.isInteger(v) && v >= 0;
const isString = (max: number): Check => (v) => typeof v === "string" && v.length <= max;
const nullable = (check: Check): Check => (v) => v === null || check(v);
const oneOf = (...values: readonly unknown[]): Check => (v) => values.includes(v);
const recordOf = (check: Check): Check => (v) =>
  isPlainObject(v) && Object.keys(v).length <= 1000 && Object.entries(v).every(([k, x]) => isSafeKey(k) && check(x));

const PROGRESS_SCHEMA: Record<keyof ProgressData, Check> = {
  completed: recordOf(isBool),
  code: recordOf(isString(MAX_CODE_LENGTH)),
  passAttempts: recordOf(isCount),
  failedAttempts: recordOf(isCount),
  usedSolution: recordOf(isBool),
  usedPaste: recordOf(isBool),
  pasteTimes: (v) => Array.isArray(v) && v.length <= 50 && v.every((t) => typeof t === "number" && Number.isFinite(t) && t >= 0),
  earnedBadges: recordOf(isBool),
  streak: isCount,
  bestStreak: isCount,
  lastVisitDay: nullable(isString(10)),
  storySeen: recordOf(isBool),
  sandboxCode: recordOf(isString(MAX_CODE_LENGTH)),
  completionDate: nullable(isString(40)),
  completedAt: recordOf((v) => typeof v === "number" && Number.isFinite(v) && v >= 0),
  lastPlace: nullable(
    (v) =>
      isPlainObject(v) &&
      Object.keys(v).length === 3 &&
      typeof v.chapterId === "string" && isSafeKey(v.chapterId) &&
      (v.exerciseId === null || (typeof v.exerciseId === "string" && isSafeKey(v.exerciseId))) &&
      typeof v.at === "number" && Number.isFinite(v.at) && v.at >= 0,
  ),
};

const PREFERENCES_SCHEMA: Record<keyof PreferencesData, Check> = {
  name: nullable(isString(30)),
  gender: nullable(oneOf("f", "m")),
  nameAsked: isBool,
  theme: oneOf("auto", "light", "dark"),
  soundOn: isBool,
  kyaLook: isLook,
  kyaSwatches: isSwatches,
  mishkaOn: isBool,
  rappelHeure: isHeureRappel,
  mishkaLook: isMishkaLook,
  sandboxLang: oneOf("pseudo", "python"),
  classId: nullable(isString(24)),
  lastName: nullable(isString(40)),
  country: nullable(isString(60)),
  profileDone: isBool,
  espace: nullable(oneOf("eleve", "pro")),
};

type Validated<T> = { ok: true; value: Partial<T> } | { ok: false; field: string };

function validate<T>(input: unknown, schema: Record<keyof T, Check>): Validated<T> {
  if (!isPlainObject(input)) return { ok: false, field: "(root)" };
  const value: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(input)) {
    const check = (schema as Record<string, Check>)[key];
    if (!check || !check(v)) return { ok: false, field: key };
    value[key] = v;
  }
  return { ok: true, value: value as Partial<T> };
}

export const validateProgress = (input: unknown) => validate<ProgressData>(input, PROGRESS_SCHEMA);
export const validatePreferences = (input: unknown) => validate<PreferencesData>(input, PREFERENCES_SCHEMA);
export { isPlainObject };

// ---------------------------------------------------------------------------------------------
// Validation des nouveaux documents (devoirs, annonces).
// ---------------------------------------------------------------------------------------------

const DEVOIR_SCHEMA: Record<string, Check> = {
  classId: isString(24),
  exerciseId: isString(64),
  title: isString(100),
  dueDate: nullable(isString(40)),
  startAt: nullable(isString(40)),
  endAt: nullable(isString(40)),
};

const DEVOIR_SOUMIS_SCHEMA: Record<string, Check> = {
  devoirId: isString(24),
  userId: isString(24),
  status: oneOf("en_cours", "termine"),
  note: nullable(isString(500)),
};

const ANNONCE_SCHEMA: Record<string, Check> = {
  classId: isString(24),
  title: isString(100),
  content: isString(2000),
};

export const validateDevoir = (input: unknown) => {
  if (!isPlainObject(input)) return { ok: false, field: "(root)" };
  const value: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(input)) {
    const check = (DEVOIR_SCHEMA as Record<string, Check>)[key];
    if (key === "_id" || key === "createdBy" || key === "createdAt") continue;
    if (!check || !check(v)) return { ok: false, field: key };
    value[key] = v;
  }
  return { ok: true, value };
};

export const validateDevoirSoumis = (input: unknown) => {
  if (!isPlainObject(input)) return { ok: false, field: "(root)" };
  const value: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(input)) {
    const check = (DEVOIR_SOUMIS_SCHEMA as Record<string, Check>)[key];
    if (key === "_id" || key === "submittedAt") continue;
    if (!check || !check(v)) return { ok: false, field: key };
    value[key] = v;
  }
  return { ok: true, value };
};

export const validateAnnonce = (input: unknown) => {
  if (!isPlainObject(input)) return { ok: false, field: "(root)" };
  const value: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(input)) {
    const check = (ANNONCE_SCHEMA as Record<string, Check>)[key];
    if (key === "_id" || key === "createdBy" || key === "createdAt") continue;
    if (!check || !check(v)) return { ok: false, field: key };
    value[key] = v;
  }
  return { ok: true, value };
};
