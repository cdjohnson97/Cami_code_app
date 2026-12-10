import type { AppState } from "./types";

/**
 * First page of a brand-new visitor: « L'histoire de Kya » instead of the home page.
 *
 * A newcomer is someone with nothing saved on this device: the welcome question (name) was never
 * asked, no exercise is done, and Kya's story was never opened. The story counts as seen as soon as
 * it is opened, even if it is left half-way (the user's decision). Only the bare `/` leads there:
 * a direct link (a chapter, the map…) is always honoured. Someone who turns out to be signed in
 * (an existing account on a new device) is sent back home by AppShell once the session is known.
 */
export const STORY_PATH = "/kya";

export function isNewcomer(s: Pick<AppState, "nameAsked" | "completed"> & { kyaStorySeen: boolean }): boolean {
  return !s.kyaStorySeen && !s.nameAsked && Object.keys(s.completed).length === 0;
}
