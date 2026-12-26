/**
 * Inputs of the step function (ADR 0015), told apart by `kind`.
 */
import type { PlayerId } from "./match-state";

/** Input: the engine plays the next point itself and counts it. */
export type PlayPointInput = {
  readonly kind: "playPoint";
  /** Adds the intermediate values to every shot event; the course of the point stays the same. */
  readonly withIntermediateValues?: boolean;
};

/** Input of M1: the winning player of a point (from the test point source); goes with #172. */
export type PointResultInput = {
  readonly kind: "pointResult";
  readonly winningPlayer: PlayerId;
};

/** All inputs of the step function. */
export type MatchInput = PlayPointInput | PointResultInput;
