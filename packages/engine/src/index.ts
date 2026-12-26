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
export type { MatchInput, PlayPointInput, PointResultInput } from "./match/match-input";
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

export type { Balancing, ServeType, ShotType } from "./balancing/balancing";
export type { BounceResult, Coordinate, CourtHalf, NamedArea, ServiceSide } from "./court/court";
export type { Handedness, Player } from "./player/player";

export { simulatePoint } from "./point-simulation/simulate-point";
export type { PointSituation, SimulatedPoint } from "./point-simulation/simulate-point";
export type { ArrivalBand, ShotSide } from "./point-simulation/arrival";
export type {
  HitShot,
  OpponentArrival,
  PointEnding,
  ServeNumber,
  ShotEvent,
  ShotIntermediateValues,
} from "./point-simulation/shot-event";
