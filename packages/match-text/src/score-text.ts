/**
 * German texts for the score (Spielstand) and the final score of a match.
 * See docs/design/01-match-loop.md ("Zählung") and ADR 0015.
 */
import type { MatchScore, PerPlayer, PlayerId, SetResult } from "@tennis-manager/engine";

/** Short name of a player. Names of their own come with the player selection (M9). */
export const PLAYER_LABEL: { readonly [P in PlayerId]: string } = { playerA: "A", playerB: "B" };

// Game points 0 to 3 are shown as 0, 15, 30, 40; advantage and deuce are special (ADR 0015).
const GAME_POINT_LABEL = ["0", "15", "30", "40"];
// Fixed tennis rule, not a balancing value (code-conventions.md, §4): 3 points (40) each
// is deuce, see docs/design/01-match-loop.md ("Zählung"). The engine keeps its own copy
// internal, so the texts need this one.
const DEUCE_POINTS = 3;

function otherPlayer(player: PlayerId): PlayerId {
  return player === "playerA" ? "playerB" : "playerA";
}

/** Two counts in the order A:B, or with the given player first. */
export function countPairText(counts: PerPlayer, firstPlayer: PlayerId = "playerA"): string {
  return `${String(counts[firstPlayer])}:${String(counts[otherPlayer(firstPlayer)])}`;
}

/** Points of one player in a game. With the advantage he has one point more than 40. */
function gamePointsOf(points: PerPlayer, player: PlayerId): string {
  return points[player] > DEUCE_POINTS ? "Vorteil" : (GAME_POINT_LABEL[points[player]] ?? "");
}

/** Points of one player in the current game or tiebreak, e.g. for a scoreboard: 30, Vorteil, 5. */
export function playerPointsText(score: MatchScore, player: PlayerId): string {
  return score.tiebreak === null
    ? gamePointsOf(score.points, player)
    : String(score.tiebreak.points[player]);
}

/** Points in one text: 15:30, Einstand, Vorteil A, Tiebreak 5:4. */
export function pointsText({ points, tiebreak }: MatchScore): string {
  if (tiebreak !== null) {
    return `Tiebreak ${countPairText(tiebreak.points)}`;
  }
  const { playerA, playerB } = points;
  if (playerA >= DEUCE_POINTS && playerB >= DEUCE_POINTS) {
    return playerA === playerB
      ? "Einstand"
      : `Vorteil ${PLAYER_LABEL[playerA > playerB ? "playerA" : "playerB"]}`;
  }
  return `${gamePointsOf(points, "playerA")}:${gamePointsOf(points, "playerB")}`;
}

/** Points of the loser of the set in its tiebreak in brackets, or nothing without a tiebreak. */
function tiebreakSuffix({ tiebreak, winningPlayer }: SetResult): string {
  return tiebreak === null ? "" : ` (${String(tiebreak[otherPlayer(winningPlayer)])})`;
}

/**
 * Shows a set result the usual tennis way, in the order A:B or with the given player first:
 * 6:4, or 7:6 (5) after a tiebreak, where the number in brackets is the tiebreak points of
 * the set's loser (Issue #100; "Satzergebnis" in docs/design/glossar.md).
 */
export function setResultText(setResult: SetResult, firstPlayer: PlayerId = "playerA"): string {
  return countPairText(setResult.games, firstPlayer) + tiebreakSuffix(setResult);
}

/** Games of one player in a finished set; the loser of a tiebreak also gets its points: 6 (5). */
export function playerSetGamesText(setResult: SetResult, player: PlayerId): string {
  const suffix = player === setResult.winningPlayer ? "" : tiebreakSuffix(setResult);
  return String(setResult.games[player]) + suffix;
}

/** Final score with the winner first: B gewinnt 2:0 (6:4, 7:6 (5)). */
export function finalScoreText(winningPlayer: PlayerId, score: MatchScore): string {
  const results = score.setResults.map((result) => setResultText(result, winningPlayer));
  const sets = countPairText(score.sets, winningPlayer);
  return `${PLAYER_LABEL[winningPlayer]} gewinnt ${sets} (${results.join(", ")})`;
}
