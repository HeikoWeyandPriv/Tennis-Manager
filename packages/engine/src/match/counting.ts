/**
 * Counting rules shared by the step function and the importance calculation.
 * See docs/design/01-match-loop.md ("Zählung").
 */
import type { PerPlayer, PlayerId } from "./match-state";
import { otherPlayer } from "./match-state";

// Fixed tennis rules, not balancing values (code-conventions.md, §4), see
// docs/design/01-match-loop.md ("Zählung"):
// a game is won with 4 points and a two-point lead; 3 points (40) each is deuce.
export const POINTS_TO_WIN_GAME = 4;
export const GAME_LEAD = 2;
export const DEUCE_POINTS = 3;
// A set needs a two-game lead, a tiebreak a two-point lead.
export const SET_LEAD = 2;
export const TIEBREAK_LEAD = 2;
// In a tiebreak the first server serves one point, then each player serves two points.
export const TIEBREAK_POINTS_PER_SERVE = 2;

/** True if `winningPlayer` has at least `target` and a lead of `lead` over the opponent. */
export function hasWon(
  counts: PerPlayer,
  winningPlayer: PlayerId,
  target: number,
  lead: number,
): boolean {
  const own = counts[winningPlayer];
  return own >= target && own - counts[otherPlayer(winningPlayer)] >= lead;
}

/** Adds one to the count of `player`. */
export function increment(counts: PerPlayer, player: PlayerId): PerPlayer {
  return { ...counts, [player]: counts[player] + 1 };
}

/**
 * Points after `winningPlayer` wins a point, or `null` if the point wins the game.
 * Points stay within 0 to 4: losing the advantage at 4:3 goes back to deuce 3:3.
 */
export function pointsAfterPoint(points: PerPlayer, winningPlayer: PlayerId): PerPlayer | null {
  const counted = increment(points, winningPlayer);
  if (hasWon(counted, winningPlayer, POINTS_TO_WIN_GAME, GAME_LEAD)) {
    return null;
  }
  const opponent = otherPlayer(winningPlayer);
  if (counted[winningPlayer] === POINTS_TO_WIN_GAME && counted[opponent] === POINTS_TO_WIN_GAME) {
    return { ...counted, [winningPlayer]: DEUCE_POINTS, [opponent]: DEUCE_POINTS };
  }
  return counted;
}

/** Sum of both players' counts, e.g. games played in the set. */
export function total(counts: PerPlayer): number {
  return counts.playerA + counts.playerB;
}

/** True if both players have the same count and it is at least `min`. */
export function isLevelFrom(counts: PerPlayer, min: number): boolean {
  return counts.playerA === counts.playerB && counts.playerA >= min;
}
