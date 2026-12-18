import { isProId } from "../pro/course";
import type { AppState } from "../types";

/**
 * Where the bare `/` leads. KyaCode has two separate spaces: the learners' course and KyaCode Pro.
 * Someone we know nothing about first sees the common front door (/bienvenue) and picks one; the
 * choice (`espace`) follows the account. Learners from before that choice existed (anything done on
 * the course) are never asked. Only `/` is redirected: a direct link is always honoured.
 */
export const DOOR_PATH = "/bienvenue";

type S = Pick<AppState, "espace" | "completed" | "code" | "lastPlace">;
const onCourse = (s: S) => !!s.lastPlace || [...Object.keys(s.completed), ...Object.keys(s.code)].some((id) => !isProId(id));

export function startPath(s: S): "/" | "/pro" | typeof DOOR_PATH {
  if (s.espace === "pro") return "/pro";
  return s.espace === "eleve" || onCourse(s) ? "/" : DOOR_PATH;
}

/** Espace to remember when someone starts KyaCode Pro by its own address, without passing the door. */
export const espaceAfterPro = (s: S): AppState["espace"] => s.espace ?? (onCourse(s) ? null : "pro");
