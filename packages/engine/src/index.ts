/**
 * Public interface of the engine.
 *
 * Everything other packages may use from the engine is exported here.
 * Rules: see ADR 0003 (no browser APIs, deterministic, serializable state).
 */

/** Placeholder until the first real engine function exists. */
export const ENGINE_NAME = "Tennis Manager Engine";

export { RNG_PURPOSES, assertValidSeed, createRngStreams, nextFloat, nextInt } from "./rng/rng";
export type { RngDraw, RngPurpose, RngState, RngStreams } from "./rng/rng";
