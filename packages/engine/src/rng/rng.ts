/**
 * Deterministic random number generator with one stream per purpose.
 * See ADR 0016 (generator, seed, streams) and ADR 0003 (deterministic engine).
 *
 * Algorithm: Mulberry32, a small well-known 32-bit PRNG. Its whole state is one
 * unsigned 32-bit integer, so each stream is trivially JSON-serializable.
 * Stream states are derived from the start seed with the "lowbias32" integer hash.
 * Not suitable for cryptography; it only needs to be reproducible and well spread.
 *
 * Known limitation: Mulberry32 advances its state by a constant (a Weyl sequence
 * with period 2^32), so all streams are windows onto the same cycle. For rare
 * seeds two streams start close together and one replays the other after a few
 * hundred draws (e.g. seed 1261534: matchStart reaches the start of bouncePoint
 * after 831 draws). This is acceptable for a game; a generator with a larger
 * state would be needed to rule it out.
 */

/** Purpose of a stream (ADR 0016): point simulation, bounce points, match start. */
export type RngPurpose = "pointSimulation" | "bouncePoint" | "matchStart";

/** One stream: its whole state is a single unsigned 32-bit integer. Plain data. */
export type RngStream = { readonly state: number };

/** One independent stream per purpose. Part of the game state. */
export type RngStreams = { readonly [P in RngPurpose]: RngStream };

/** A drawn value together with the advanced stream. */
export type RngDraw = { readonly value: number; readonly rngStream: RngStream };

/**
 * Fixed derivation index per purpose, the only place where it is defined.
 * Never change or reorder existing indices: saved seeds (scripts, mass tests,
 * "play the match again") would silently produce different matches. New purposes
 * get the next free index (ADR 0016: the mapping must stay documented).
 */
const RNG_STREAM_INDEX: { readonly [P in RngPurpose]: number } = {
  pointSimulation: 0,
  bouncePoint: 1,
  matchStart: 2,
};

const UINT32_MAX = 0xffffffff;
const UINT32_RANGE = UINT32_MAX + 1;

/**
 * Golden-ratio constant 2^32 / phi, the usual Weyl increment for spreading seeds.
 * Multiplied by the stream index, it gives each purpose a distinct hash input.
 */
const STREAM_SPREAD = 0x9e3779b9;

/*
 * Constants of the "lowbias32" integer hash (Chris Wellons, hash-prospector),
 * used to derive the stream states (ADR 0016). They are part of the algorithm:
 * changing any of them changes every stream and breaks saved seeds.
 */
const HASH_SHIFT_FIRST = 16;
const HASH_MULTIPLIER_FIRST = 0x7feb352d;
const HASH_SHIFT_SECOND = 15;
const HASH_MULTIPLIER_SECOND = 0x846ca68b;
const HASH_SHIFT_THIRD = 16;

/*
 * Constants of Mulberry32 (Tommy Ettinger), the generator chosen in ADR 0016.
 * They are part of the algorithm: changing any of them changes every drawn value.
 */
const MULBERRY32_INCREMENT = 0x6d2b79f5;
const MULBERRY32_SHIFT_FIRST = 15;
const MULBERRY32_SHIFT_SECOND = 7;
const MULBERRY32_ODD_MASK = 61;
const MULBERRY32_SHIFT_THIRD = 14;

/** Throws unless the seed is an integer in [0, 2^32 - 1]. */
function assertValidSeed(seed: number): void {
  if (!Number.isInteger(seed) || seed < 0 || seed > UINT32_MAX) {
    throw new Error(`Invalid seed ${String(seed)}: expected an unsigned 32-bit integer.`);
  }
}

/** Integer hash (lowbias32) that spreads nearby inputs far apart. */
function hash32(input: number): number {
  let x = input >>> 0;
  x ^= x >>> HASH_SHIFT_FIRST;
  x = Math.imul(x, HASH_MULTIPLIER_FIRST);
  x ^= x >>> HASH_SHIFT_SECOND;
  x = Math.imul(x, HASH_MULTIPLIER_SECOND);
  x ^= x >>> HASH_SHIFT_THIRD;
  return x >>> 0;
}

/** Derives the independent streams for all purposes from the start seed. */
export function createRngStreams(seed: number): RngStreams {
  assertValidSeed(seed);
  // hash32 is a bijection and the inputs differ mod 2^32 for distinct indices,
  // so the start states of all streams differ for every seed.
  const derive = (purpose: RngPurpose): RngStream => ({
    state: hash32((seed + Math.imul(RNG_STREAM_INDEX[purpose] + 1, STREAM_SPREAD)) >>> 0),
  });
  return {
    pointSimulation: derive("pointSimulation"),
    bouncePoint: derive("bouncePoint"),
    matchStart: derive("matchStart"),
  };
}

/** Draws a float in [0, 1) and returns it with the advanced stream. */
export function nextFloat(rngStream: RngStream): RngDraw {
  const state = (rngStream.state + MULBERRY32_INCREMENT) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> MULBERRY32_SHIFT_FIRST), t | 1);
  t ^= t + Math.imul(t ^ (t >>> MULBERRY32_SHIFT_SECOND), t | MULBERRY32_ODD_MASK);
  const bits = (t ^ (t >>> MULBERRY32_SHIFT_THIRD)) >>> 0;
  return { value: bits / UINT32_RANGE, rngStream: { state } };
}

/**
 * Draws an integer in [min, max] (both inclusive) and returns the advanced stream.
 * Bounds must be safe integers and the range may hold at most 2^32 values, because
 * one draw carries 32 bits; larger ranges could not reach every value. Small ranges
 * (as used in the game) are practically uniform; the bias grows with the range size.
 */
export function nextInt(rngStream: RngStream, min: number, max: number): RngDraw {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max) {
    throw new Error(
      `Invalid integer range [${String(min)}, ${String(max)}]: need safe integers, min <= max.`,
    );
  }
  const size = max - min + 1;
  if (size > UINT32_RANGE) {
    throw new Error(`Integer range [${String(min)}, ${String(max)}] exceeds 2^32 values.`);
  }
  const draw = nextFloat(rngStream);
  return { value: min + Math.floor(draw.value * size), rngStream: draw.rngStream };
}
