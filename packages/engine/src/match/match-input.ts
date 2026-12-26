/**
 * Inputs of the step function (ADR 0015), told apart by `kind`.
 */
/** Input: the engine plays the next point itself and counts it. */
export type PlayPointInput = {
  readonly kind: "playPoint";
  /** Adds the intermediate values to every shot event; the course of the point stays the same. */
  readonly withIntermediateValues?: boolean;
};

/** All inputs of the step function; more kinds may follow. */
export type MatchInput = PlayPointInput;
