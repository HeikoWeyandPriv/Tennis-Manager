/**
 * Match state (Match-Zustand) and score (Spielstand).
 * See ADR 0015 (interface and state) and ADR 0003 (plain, serializable data).
 */
import type { RngStreams } from "../rng/rng";
import type { ScoringFormat } from "./scoring-format";

/** The two players of a match; the only place where their ids are listed. */
export const PLAYER_IDS = ["playerA", "playerB"] as const;

/** Id of one of the two players of a match. */
export type PlayerId = (typeof PLAYER_IDS)[number];

/** A count per player. */
export type PerPlayer = { readonly [P in PlayerId]: number };

/**
 * Score of the match (ADR 0015, supplement from #97).
 * Points in a game run from 0 to 4: 0, 1, 2, 3 stand for 0, 15, 30, 40 and 4 for
 * advantage. Deuce is always 3:3; losing the advantage goes back to 3:3. Showing
 * the points as 0/15/30/40/deuce/advantage is up to the user interface.
 * Sets won are counted in `sets`. While a tiebreak runs, its points are counted
 * unbounded in `tiebreak` (two-point lead, e.g. 9:7); `points` then stays 0:0 so
 * that it keeps its 0 to 4 range (ADR 0015, supplement from #98).
 */
export type MatchScore = {
  /** Points in the current game (0 to 4). */
  readonly points: PerPlayer;
  /** Games in the current set. */
  readonly games: PerPlayer;
  /** Sets won in the match. */
  readonly sets: PerPlayer;
  /** Points in the running tiebreak, or `null` when no tiebreak is running. */
  readonly tiebreak: PerPlayer | null;
};

/** Match state: plain, JSON-serializable data. */
export type MatchState = {
  readonly scoringFormat: ScoringFormat;
  readonly score: MatchScore;
  readonly server: PlayerId;
  readonly rngStreams: RngStreams;
};

/** Narrows an unknown value to a player id (inputs may come from JSON). */
export function isPlayerId(value: unknown): value is PlayerId {
  return PLAYER_IDS.some((id) => id === value);
}

/** The opponent of the given player. */
export function otherPlayer(player: PlayerId): PlayerId {
  return player === PLAYER_IDS[0] ? PLAYER_IDS[1] : PLAYER_IDS[0];
}

/** A fresh count of zero per player (never shared between states). */
export function zeroPerPlayer(): PerPlayer {
  return { playerA: 0, playerB: 0 };
}
