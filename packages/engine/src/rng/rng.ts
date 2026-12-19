/**
 * Deterministic random number generator with one stream per purpose.
 * See ADR 0016 (generator, seed, streams) and ADR 0003 (deterministic engine).
 *
 * Algorithm: Mulberry32, a small well-known 32-bit PRNG. Its whole state is one
 * unsigned 32-bit integer, so each stream state is trivially JSON-serializable.
 * Stream seeds are derived from the start seed with the "lowbias32" integer hash.
 * Not suitable for cryptography; it only needs to be reproducible and well spread.
 */

/** Purposes that get their own stream, so extra draws in one never shift another. */
export const RNG_PURPOSES = ["pointSimulation", "bouncePoint", "matchStart"] as const;

export type RngPurpose = (typeof RNG_PURPOSES)[number];

/** State of one stream: a single unsigned 32-bit integer. Plain data. */
export type RngState = { readonly state: number };

/** One independent stream state per purpose. Part of the game state. */
export type RngStreams = { readonly [P in RngPurpose]: RngState };

/** A drawn value together with the advanced stream state. */
export type RngDraw<T> = { readonly value: T; readonly rng: RngState };

const UINT32_MAX = 0xffffffff;
const UINT32_RANGE = UINT32_MAX + 1;

/** Throws unless the seed is an integer in [0, 2^32 - 1]. */
export function assertValidSeed(seed: number): void {
  if (!Number.isInteger(seed) || seed < 0 || seed > UINT32_MAX) {
    throw new Error(`Invalid seed ${String(seed)}: expected an unsigned 32-bit integer.`);
  }
}

/** Integer hash (lowbias32) that spreads nearby inputs far apart. */
function hash32(input: number): number {
  let x = input >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}

/** Derives the independent streams for all purposes from the start seed. */
export function createRngStreams(seed: number): RngStreams {
  assertValidSeed(seed);
  const streamState = (index: number): RngState => ({
    // The index offset keeps streams distinct even though the seed is shared.
    state: hash32((seed + Math.imul(index + 1, 0x9e3779b9)) >>> 0),
  });
  return {
    pointSimulation: streamState(0),
    bouncePoint: streamState(1),
    matchStart: streamState(2),
  };
}

/** Draws a float in [0, 1) and returns it with the advanced state. */
export function nextFloat(rng: RngState): RngDraw<number> {
  const state = (rng.state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const bits = (t ^ (t >>> 14)) >>> 0;
  return { value: bits / UINT32_RANGE, rng: { state } };
}

/** Draws an integer in [min, max] (both inclusive) and returns the advanced state. */
export function nextInt(rng: RngState, min: number, max: number): RngDraw<number> {
  if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) {
    throw new Error(
      `Invalid integer range [${String(min)}, ${String(max)}]: expected integers with min <= max.`,
    );
  }
  const draw = nextFloat(rng);
  return { value: min + Math.floor(draw.value * (max - min + 1)), rng: draw.rng };
}
