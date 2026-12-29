import type { RandomSource } from "@tennis-manager/config";

/** Constants of the algorithm Mulberry32. */
const STATE_STEP = 0x6d2b79f5;
const SHIFTS = [15, 7, 14] as const;
const ODD_MASK = 61;

/** Seed range of the engine: whole numbers of 32 bits (ADR 0016). */
export const SEED_RANGE = 2 ** 32;

/**
 * Reproducible draws from 0 to 1 for the varied test players with the
 * same algorithm as the engine (Mulberry32, packages/engine/src/rng/rng.ts). The generator of
 * the engine is internal and belongs to the match, so the tool has its own.
 */
export function randomSource(seed: number): RandomSource {
  let state = seed >>> 0;
  return () => {
    state = (state + STATE_STEP) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> SHIFTS[0]), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> SHIFTS[1]), mixed | ODD_MASK);
    return ((mixed ^ (mixed >>> SHIFTS[2])) >>> 0) / SEED_RANGE;
  };
}
