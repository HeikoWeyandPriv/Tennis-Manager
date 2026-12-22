/**
 * Public interface of the engine.
 *
 * Everything other packages may use from the engine is exported here.
 * Rules: see ADR 0003 (no browser APIs, deterministic, serializable state).
 */

export { createRngStreams, nextFloat, nextInt } from "./rng/rng";
export type { RngDraw, RngPurpose, RngStream, RngStreams } from "./rng/rng";

export { startMatch, step } from "./match/match";
export type { StepResult } from "./match/match";
export type { MatchConfig } from "./match/match-config";
export type {
  ChangeoverEvent,
  GameEvent,
  MatchEndEvent,
  MatchEvent,
  PointEvent,
  SetBreakEvent,
  SetEvent,
} from "./match/match-event";
export type { Importance } from "./match/importance";
export type { MatchInput, PointResultInput } from "./match/match-input";
export type {
  MatchScore,
  MatchState,
  PerPlayer,
  PlayerId,
  SetResult,
  TiebreakScore,
} from "./match/match-state";
export { STANDARD_SCORING_FORMAT } from "./match/scoring-format";
export type { ScoringFormat } from "./match/scoring-format";

export type { Balancing } from "./balancing/balancing";
export type { Handedness, Player } from "./player/player";
