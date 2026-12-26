/**
 * Match state (Match-Zustand) and score (Spielstand).
 * See ADR 0015 (interface and state) and ADR 0003 (plain, serializable data).
 */
import type { Balancing } from "../balancing/balancing";
import type { CourtHalf } from "../court/court";
import type { Player } from "../player/player";
import type { RngStreams } from "../rng/rng";
import type { Importance } from "./importance";
import type { ScoringFormat } from "./scoring-format";

/** The two players of a match; the only place where their ids are listed. */
export const PLAYER_IDS = ["playerA", "playerB"] as const;

/** Id of one of the two players of a match. */
export type PlayerId = (typeof PLAYER_IDS)[number];

/** A count per player. */
export type PerPlayer = { readonly [P in PlayerId]: number };

/** Running tiebreak: its points (unbounded, two-point lead) and who served first in it. */
export type TiebreakScore = {
  readonly points: PerPlayer;
  readonly firstServer: PlayerId;
};

/** Result of a finished set, e.g. 7:6 with the tiebreak 7:5 (ADR 0015, supplement from #98). */
export type SetResult = {
  readonly winningPlayer: PlayerId;
  /** Final games of the set, e.g. 6:4 or 7:6. */
  readonly games: PerPlayer;
  /** Final points of the tiebreak, e.g. 7:5, or `null` if the set had no tiebreak. */
  readonly tiebreak: PerPlayer | null;
};

/**
 * Score of the match (ADR 0015, supplements from #97 and #98).
 * Points in a game run from 0 to 4: 0, 1, 2, 3 stand for 0, 15, 30, 40 and 4 for
 * advantage. Deuce is always 3:3; losing the advantage goes back to 3:3. Showing
 * the points as 0/15/30/40/deuce/advantage is up to the user interface.
 * While a tiebreak runs, its points are counted in `tiebreak` and `points` stays 0:0.
 */
export type MatchScore = {
  /** Points in the current game (0 to 4). */
  readonly points: PerPlayer;
  /** Games in the current set. */
  readonly games: PerPlayer;
  /** Sets won in the match. */
  readonly sets: PerPlayer;
  /** The running tiebreak, or `null` when no tiebreak is running. */
  readonly tiebreak: TiebreakScore | null;
  /** Results of all finished sets in order; at the match end this is the final score. */
  readonly setResults: readonly SetResult[];
};

/** Match state: plain, JSON-serializable data. It holds everything needed to play on (ADR 0015). */
export type MatchState = {
  readonly scoringFormat: ScoringFormat;
  readonly players: { readonly [P in PlayerId]: Player };
  /** The values this match started with; later changes only apply to new matches. */
  readonly balancing: Balancing;
  readonly score: MatchScore;
  readonly server: PlayerId;
  /** Half on which each player stands at the next point. */
  readonly courtHalves: { readonly [P in PlayerId]: CourtHalf };
  /** Importance of the last played point (ADR 0015); 0 (normal) before the first point. */
  readonly importance: Importance;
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
