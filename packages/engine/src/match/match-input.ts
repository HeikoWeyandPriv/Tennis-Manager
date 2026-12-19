/**
 * Inputs of the step function (ADR 0015), told apart by `kind`.
 */
import type { PlayerId } from "./match-state";

/** Input of M1: the winning player of a point (from the test point source). */
export type PointResultInput = {
  readonly kind: "pointResult";
  readonly winningPlayer: PlayerId;
};

/** All inputs of the step function. */
export type MatchInput = PointResultInput;
