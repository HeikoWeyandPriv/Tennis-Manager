/**
 * Events of the step function (ADR 0015, ADR 0012), told apart by `kind`.
 */
import type { PointEnding, ShotEvent } from "../point-simulation/shot-event";
import type { Importance } from "./importance";
import type { MatchScore, PlayerId, SetResult } from "./match-state";

// Every event of a step except the shots carries the same score: the one after the whole
// step is resolved, i.e. the score of the new state (ADR 0015, supplements from #97 and #98).

/** Event: a point was played. */
export type PointEvent = {
  readonly kind: "point";
  readonly winningPlayer: PlayerId;
  readonly score: MatchScore;
  /** Importance of the played point (not of the next one), ADR 0015. */
  readonly importance: Importance;
  /** `null` if the point was not played but given by the input "pointResult"; goes with #172. */
  readonly pointEnding: PointEnding | null;
};

/** Event: a game ended (a tiebreak counts as one game). */
export type GameEvent = {
  readonly kind: "game";
  readonly winningPlayer: PlayerId;
  readonly score: MatchScore;
};

/** Event: a set ended. `setResult` holds its final games and, if any, the tiebreak. */
export type SetEvent = {
  readonly kind: "set";
  readonly winningPlayer: PlayerId;
  readonly score: MatchScore;
  readonly setResult: SetResult;
};

/**
 * Event: the match ended. `score.setResults` is the final score with every set,
 * e.g. 6:4, 3:6, 7:6 (5). Named `MatchEndEvent` because `MatchEvent` is the union.
 */
export type MatchEndEvent = {
  readonly kind: "match";
  readonly winningPlayer: PlayerId;
  readonly score: MatchScore;
};

/** Event: sides are changed (rhythm: docs/design/01-match-loop.md). No winner applies. */
export type ChangeoverEvent = {
  readonly kind: "changeover";
  readonly score: MatchScore;
};

/** Event: break after a set while the match goes on; replaces the changeover at the set end. */
export type SetBreakEvent = {
  readonly kind: "setBreak";
  readonly score: MatchScore;
};

/**
 * All events of the step function, in the order
 * shots -> point -> game -> set -> changeover or setBreak, or match (ADR 0015).
 */
export type MatchEvent =
  ShotEvent | PointEvent | GameEvent | SetEvent | ChangeoverEvent | SetBreakEvent | MatchEndEvent;
