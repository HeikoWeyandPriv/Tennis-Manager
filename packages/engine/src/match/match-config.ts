/**
 * Match configuration of M1 (docs/design/01-match-loop.md, "Hinweis zu M1").
 */
import type { PlayerId } from "./match-state";
import type { ScoringFormat } from "./scoring-format";

/** Complete input to start a match in M1: scoring format, seed, optional first server. */
export type MatchConfig = {
  readonly scoringFormat: ScoringFormat;
  readonly seed: number;
  /** For tests and mass tests only; without it the coin toss decides. */
  readonly firstServer?: PlayerId;
};
