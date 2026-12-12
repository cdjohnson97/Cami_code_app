// Ask Mishka to come and say something right now (MishkaCameo listens), e.g. the paste rule.
// A DOM event rather than store state: it is a one-off message, nothing to persist or sync.
export const MISHKA_SAY = "mishka-say";
export type MishkaSay = { text: string; stern?: boolean };

export function mishkaSay(detail: MishkaSay) {
  window.dispatchEvent(new CustomEvent<MishkaSay>(MISHKA_SAY, { detail }));
}
