/**
 * Events of the step function (ADR 0015, ADR 0012), told apart by `kind`.
 */
import type { MatchScore, PerPlayer, PlayerId } from "./match-state";

/**
 * Event: a point was played. The score is the one after the point is resolved;
 * when the point wins a game, it equals the score of the following game event.
 */
export type PointEvent = {
  readonly kind: "point";
  readonly winningPlayer: PlayerId;
  readonly score: MatchScore;
};

/** Event: a game ended. The score is the one after the game (points reset). */
export type GameEvent = {
  readonly kind: "game";
  readonly winningPlayer: PlayerId;
  readonly score: MatchScore;
};

/**
 * Event: a set ended. The score is the one after the set (games reset to 0:0,
 * set counted); `games` are the final games of the finished set, e.g. 7:6.
 */
export type SetEvent = {
  readonly kind: "set";
  readonly winningPlayer: PlayerId;
  readonly score: MatchScore;
  readonly games: PerPlayer;
};

/** Event: the match ended. The score is the final score (sets decide). */
export type MatchEndEvent = {
  readonly kind: "match";
  readonly winningPlayer: PlayerId;
  readonly score: MatchScore;
};

/** All events of the step function, in the order point -> game -> set -> match (ADR 0015). */
export type MatchEvent = PointEvent | GameEvent | SetEvent | MatchEndEvent;
