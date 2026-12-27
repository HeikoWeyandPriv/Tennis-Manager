/**
 * Public interface of the engine.
 *
 * Everything other packages may use from the engine is exported here.
 * Rules: see ADR 0003 (no browser APIs, deterministic, serializable state).
 */

// Part of the match state; the random number generator itself is internal (ADR 0016).
export type { RngStreams } from "./rng/rng";

export { startMatch, step } from "./match/match";
export type { MatchConfig } from "./match/match-config";
export type {
  ChangeoverEvent,
  GameEvent,
  MatchEndEvent,
  MatchEvent,
  PointEvent,
  SetBreakEvent,
  SetEvent,
  StepResult,
} from "./match/match-event";
export type { Importance } from "./match/importance";
export type { MatchInput, PlayPointInput } from "./match/match-input";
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

export type { Balancing, ServeType, ShotMixType, ShotType } from "./balancing/balancing";
export { COURT } from "./court/court";
export type { BounceResult, Coordinate, CourtHalf, NamedArea, ServiceSide } from "./court/court";
export type { Handedness, Player } from "./player/player";

export type { ArrivalBand, ShotSide } from "./point-simulation/arrival";
export type { PlayerMovement } from "./point-simulation/movement";
export type {
  HitShot,
  OpponentArrival,
  PointEnding,
  ServeNumber,
  ShotEvent,
  ShotIntermediateValues,
} from "./point-simulation/shot-event";
