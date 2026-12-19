/**
 * Types of the match state, inputs and events.
 * See ADR 0015 (interface and state), ADR 0012 (events) and ADR 0003 (plain data).
 */
import type { RngStreams } from "../rng/rng";
import type { ScoringFormat } from "./scoring-format";

/** The two players of a match. */
export type PlayerId = "playerA" | "playerB";

/** A count per player. */
export type PerPlayer = { readonly [P in PlayerId]: number };

/**
 * Score of the match. Points are raw counts (0, 1, 2, 3 ... mean 0, 15, 30, 40 ...),
 * so deuce and advantage follow from the counts. Sets and tiebreak will be added
 * here as further fields (next issue) without changing the existing ones.
 */
export type MatchScore = {
  /** Points in the current game. */
  readonly points: PerPlayer;
  /** Games in the current set. */
  readonly games: PerPlayer;
};

/** Input of M1: the winner of a point (from the test point source). */
export type PointResultInput = { readonly art: "pointResult"; readonly winner: PlayerId };

/** All inputs of the step function, told apart by `art`. */
export type MatchInput = PointResultInput;

/** Event: a point was played. Score is the one right after the point. */
export type PointEvent = {
  readonly art: "point";
  readonly winner: PlayerId;
  readonly score: MatchScore;
};

/** Event: a game ended. Score is the one after the game (points reset). */
export type GameEvent = {
  readonly art: "game";
  readonly winner: PlayerId;
  readonly score: MatchScore;
};

/** All events of the step function, in the order point -> game (ADR 0015). */
export type MatchEvent = PointEvent | GameEvent;

/** Match state: plain, JSON-serializable data. */
export type MatchState = {
  readonly scoringFormat: ScoringFormat;
  readonly score: MatchScore;
  readonly server: PlayerId;
  readonly rngStreams: RngStreams;
};

/** Match configuration of M1 (docs/design/01-match-loop.md, "Hinweis zu M1"). */
export type MatchConfig = {
  readonly scoringFormat: ScoringFormat;
  readonly seed: number;
  /** For tests only; without it the coin toss decides. */
  readonly firstServer?: PlayerId;
};

/** Result of one step. */
export type StepResult = { readonly state: MatchState; readonly events: readonly MatchEvent[] };
