/**
 * Draws built on the random number generator: weighted choice and normal distribution.
 * They only turn numbers into results; what is drawn from which stream is decided by the
 * callers (ADR 0016).
 */
import { nextFloat, type RngStream } from "./rng";

/** An option with its weight; weights are relative and need not add up to 1. */
export type WeightedOption<T> = readonly [option: T, weight: number];

/**
 * Picks one option by weight with exactly one draw. The order of the options is part of the
 * result, so callers pass a fixed order instead of the key order of some input.
 */
export function pickWeighted<T>(
  rngStream: RngStream,
  options: readonly WeightedOption<T>[],
): { readonly option: T; readonly rngStream: RngStream } {
  for (const [option, weight] of options) {
    if (!Number.isFinite(weight) || weight < 0) {
      throw new Error(
        `Invalid weight ${String(weight)} of ${String(option)}: expected a finite number >= 0.`,
      );
    }
  }
  const total = options.reduce((sum, [, weight]) => sum + weight, 0);
  const draw = nextFloat(rngStream);
  let rest = draw.value * total;
  let picked: { readonly option: T } | undefined;
  for (const [option, weight] of options) {
    if (weight === 0) {
      continue;
    }
    // Kept as the result if rounding leaves a tiny rest after the last option.
    picked = { option };
    if (rest < weight) {
      break;
    }
    rest -= weight;
  }
  if (picked === undefined) {
    throw new Error("Cannot pick an option: expected at least one weight above 0.");
  }
  return { option: picked.option, rngStream: draw.rngStream };
}

/** The factor 2 of the Box-Muller formulas, part of the algorithm. */
const BOX_MULLER_FACTOR = 2;

/**
 * Draws two independent values from the standard normal distribution (mean 0, standard
 * deviation 1) with the Box-Muller transform, which turns two draws into two values.
 */
export function nextNormalPair(rngStream: RngStream): {
  readonly values: readonly [number, number];
  readonly rngStream: RngStream;
} {
  const first = nextFloat(rngStream);
  const second = nextFloat(first.rngStream);
  // A draw can be 0 but never 1; the logarithm needs it the other way round.
  const radius = Math.sqrt(-BOX_MULLER_FACTOR * Math.log(1 - first.value));
  const angle = BOX_MULLER_FACTOR * Math.PI * second.value;
  return {
    values: [radius * Math.cos(angle), radius * Math.sin(angle)],
    rngStream: second.rngStream,
  };
}
