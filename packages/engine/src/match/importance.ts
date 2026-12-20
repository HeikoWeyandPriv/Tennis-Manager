/**
 * Importance of a point (Wichtigkeit), a pure function of the score.
 * See docs/design/01-match-loop.md ("Wichtigkeit von Punkten") and ADR 0015.
 * Engine-internal: the pressure calculation (#38) uses it; it is not part of the
 * public interface, because the next point's importance is not provided in advance.
 */
import {
  hasWon,
  increment,
  isLevelFrom,
  pointsAfterPoint,
  SET_LEAD,
  TIEBREAK_LEAD,
} from "./counting";
import type { MatchState, PlayerId } from "./match-state";
import { PLAYER_IDS } from "./match-state";

/**
 * Importance stages (docs/design/01-match-loop.md), named after the glossary terms:
 * the highest applicable stage counts, without surcharges.
 */
export const IMPORTANCE = {
  /** Any other point. */
  normal: 0,
  /** 30:30 or deuce (Einstand). */
  deuce: 1,
  /** Game point (Spielball) of the server; in a tiebreak every point below stage 3. */
  gamePoint: 2,
  /** Break point (Breakball); in a tiebreak level from tiebreak points minus 2. */
  breakPoint: 3,
  /** Set point (Satzball), for either player. */
  setPoint: 4,
  /** Match point (Matchball), for either player. */
  matchPoint: 5,
} as const;

/** Importance stage 0 to 5, see `IMPORTANCE`. */
export type Importance = (typeof IMPORTANCE)[keyof typeof IMPORTANCE];

// 30:30 in game points (0, 15, 30, 40 are 0, 1, 2, 3).
const THIRTY_POINTS = 2;
// Tiebreak stage 3 applies at level points from "tiebreak points minus 2" (design rule,
// independent of the two-point lead).
const TIEBREAK_LEVEL_OFFSET = 2;

/** What a point won by one player would end. */
type PointOutcome = "nothing" | "game" | "set" | "match";

/** What a point won by `winningPlayer` would end, given the score of `state`. */
function pointOutcome(state: MatchState, winningPlayer: PlayerId): PointOutcome {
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
    return "nothing";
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
 * Importance of the next point in `state`: the highest applicable stage.
 * Depends only on the score, the server and the scoring format (tiebreak threshold).
 * The step function calls it with the state before a point, so the result is the
 * importance of the point just played.
 */
export function computeImportance(state: MatchState): Importance {
  const { score, scoringFormat, server } = state;
  const outcomes = PLAYER_IDS.map((player) => ({ player, outcome: pointOutcome(state, player) }));
  const anyOutcome = (outcome: PointOutcome): boolean =>
    outcomes.some((entry) => entry.outcome === outcome);
  if (anyOutcome("match")) {
    return IMPORTANCE.matchPoint;
  }
  if (anyOutcome("set")) {
    return IMPORTANCE.setPoint;
  }
  const { tiebreak } = score;
  if (tiebreak !== null) {
    // A tiebreak is one game: no break point or game point in the usual sense.
    const threshold = scoringFormat.tiebreakPoints - TIEBREAK_LEVEL_OFFSET;
    return isLevelFrom(tiebreak.points, threshold) ? IMPORTANCE.breakPoint : IMPORTANCE.gamePoint;
  }
  if (outcomes.some(({ player, outcome }) => outcome === "game" && player !== server)) {
    return IMPORTANCE.breakPoint;
  }
  if (anyOutcome("game")) {
    return IMPORTANCE.gamePoint;
  }
  return isLevelFrom(score.points, THIRTY_POINTS) ? IMPORTANCE.deuce : IMPORTANCE.normal;
}
