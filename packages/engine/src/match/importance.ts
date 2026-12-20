/**
 * Importance of a point (Wichtigkeit), a pure function of the score.
 * See docs/design/01-match-loop.md ("Wichtigkeit von Punkten") and ADR 0015.
 */
import {
  DEUCE_POINTS,
  hasWon,
  increment,
  pointsAfterPoint,
  SET_LEAD,
  TIEBREAK_LEAD,
} from "./counting";
import type { MatchState, PlayerId } from "./match-state";
import { PLAYER_IDS } from "./match-state";

/** Importance level 0 to 5: 5 match point, 4 set point, 3 break point, 2 game point, 1 level, 0 other. */
export type Importance = 0 | 1 | 2 | 3 | 4 | 5;

/** What a point won by one player would end. */
type Ending = "none" | "game" | "set" | "match";

/** The ending a point won by `winningPlayer` causes in the score of `state`. */
function endingOf(state: MatchState, winningPlayer: PlayerId): Ending {
  const { score, scoringFormat } = state;
  const { tiebreak } = score;
  const gameWon =
    tiebreak === null
      ? pointsAfterPoint(score.points, winningPlayer) === null
      : hasWon(
          increment(tiebreak.points, winningPlayer),
          winningPlayer,
          scoringFormat.tiebreakPoints,
          TIEBREAK_LEAD,
        );
  if (!gameWon) {
    return "none";
  }
  // A tiebreak always ends the set; otherwise the set needs the games and a lead.
  const setWon =
    tiebreak !== null ||
    hasWon(
      increment(score.games, winningPlayer),
      winningPlayer,
      scoringFormat.gamesPerSet,
      SET_LEAD,
    );
  if (!setWon) {
    return "game";
  }
  return score.sets[winningPlayer] + 1 >= scoringFormat.setsToWin ? "match" : "set";
}

/**
 * Importance of the next point in `state`: the highest applicable level, no surcharges.
 * Depends only on the score, the server and the scoring format (tiebreak threshold).
 */
export function computeImportance(state: MatchState): Importance {
  const { score, scoringFormat, server } = state;
  const endings = PLAYER_IDS.map((player) => ({ player, ending: endingOf(state, player) }));
  if (endings.some(({ ending }) => ending === "match")) {
    return 5;
  }
  if (endings.some(({ ending }) => ending === "set")) {
    return 4;
  }
  const { tiebreak } = score;
  if (tiebreak !== null) {
    // A tiebreak is one game: no break point and no game point (levels 2 and 3 apply directly).
    const { playerA, playerB } = tiebreak.points;
    return playerA === playerB && playerA >= scoringFormat.tiebreakPoints - TIEBREAK_LEAD ? 3 : 2;
  }
  const gameEnding = endings.find(({ ending }) => ending === "game");
  if (gameEnding !== undefined) {
    // A game point of the server, or a break point if the receiver can win the game.
    return endings.some(({ player, ending }) => ending === "game" && player !== server) ? 3 : 2;
  }
  const { playerA, playerB } = score.points;
  return playerA === playerB && playerA >= DEUCE_POINTS - 1 ? 1 : 0;
}
