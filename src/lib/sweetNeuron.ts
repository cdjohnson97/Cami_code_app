// The one-neuron "AI" of « L'histoire de Kya » (scene 7): the learner labels a few foods as sweet
// or not, Kya learns from those examples only, then guesses new foods on her own. It is a real
// (tiny) supervised learner: one input (how much sugar), a direction and a threshold — so bad
// examples really do teach her wrong things, which is the point of the scene.

export type Food = {
  emoji: string;
  name: string;
  /** The neuron's only input: how sugary the food is, from 0 to 1. */
  sugar: number;
  /** Ground truth, used only to score Kya's guesses — never to train her. */
  sweet: boolean;
};

/** Shown one by one for the learner to label (both kinds, so a careful learner teaches her well). */
export const TRAINING_FOODS: Food[] = [
  { emoji: "🍯", name: "le miel", sugar: 0.95, sweet: true },
  { emoji: "🍋", name: "le citron", sugar: 0.15, sweet: false },
  { emoji: "🍌", name: "la banane", sugar: 0.65, sweet: true },
  { emoji: "🥒", name: "le concombre", sugar: 0.08, sweet: false },
];

/** Kya guesses these by herself once trained. */
export const TEST_FOODS: Food[] = [
  { emoji: "🍉", name: "la pastèque", sugar: 0.6, sweet: true },
  { emoji: "🧅", name: "l'oignon", sugar: 0.2, sweet: false },
  { emoji: "🍇", name: "le raisin", sugar: 0.72, sweet: true },
];

export type Example = { sugar: number; sweet: boolean };

/**
 * weight 1: « sweet when sugar is above the threshold »; weight -1: the reverse (what she learns
 * if she is shown that sour things are sweet).
 */
export type Neuron = { weight: 1 | -1; threshold: number };

/** Before any example: no opinion yet, the boundary sits in the middle. */
export const UNTRAINED: Neuron = { weight: 1, threshold: 0.5 };

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * Learns from the labelled examples: the boundary goes halfway between the average sugar of what
 * she was told is sweet and the average of what she was told is not, facing whichever way the
 * examples point. With only one kind of example she can't tell the difference: everything is that
 * kind (threshold pushed off the scale).
 */
export function learn(examples: Example[]): Neuron {
  const sweet = examples.filter((e) => e.sweet).map((e) => e.sugar);
  const notSweet = examples.filter((e) => !e.sweet).map((e) => e.sugar);
  if (!sweet.length && !notSweet.length) return UNTRAINED;
  if (!notSweet.length) return { weight: 1, threshold: -0.01 }; // everything is sweet
  if (!sweet.length) return { weight: 1, threshold: 1.01 }; // nothing is sweet
  const ms = mean(sweet);
  const mn = mean(notSweet);
  return { weight: ms >= mn ? 1 : -1, threshold: (ms + mn) / 2 };
}

export function predict(neuron: Neuron, sugar: number): boolean {
  return neuron.weight === 1 ? sugar > neuron.threshold : sugar < neuron.threshold;
}
