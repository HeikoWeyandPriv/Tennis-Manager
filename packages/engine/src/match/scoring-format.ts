/**
 * Scoring format (Zählformat): how a match is counted.
 * See docs/design/01-match-loop.md ("Zählformat") and ADR 0015.
 */

/** The three parameters that define how a match is counted. Plain data. */
export type ScoringFormat = {
  /** Sets needed to win the match. */
  readonly setsToWin: number;
  /** Games needed to win a set (two-game lead required). */
  readonly gamesPerSet: number;
  /** Points needed to win a tiebreak (two-point lead required). */
  readonly tiebreakPoints: number;
};

/** The predefined "Standard" variant: two winning sets, six games, tiebreak to seven. */
export const STANDARD_SCORING_FORMAT: ScoringFormat = {
  setsToWin: 2,
  gamesPerSet: 6,
  tiebreakPoints: 7,
};

// Below 3 tiebreak points the "level from tiebreak points minus 2" rule would
// already apply at 0:0 (docs/design/01-match-loop.md).
const MIN_SETS_TO_WIN = 1;
const MIN_GAMES_PER_SET = 1;
const MIN_TIEBREAK_POINTS = 3;

function assertAtLeast(name: string, value: number, min: number): void {
  if (!Number.isInteger(value) || value < min) {
    throw new Error(
      `Invalid scoring format: ${name} is ${String(value)}, expected an integer >= ${String(min)}.`,
    );
  }
}

/** Throws unless the scoring format meets the minimum values of the design. */
export function assertValidScoringFormat(scoringFormat: ScoringFormat): void {
  assertAtLeast("setsToWin", scoringFormat.setsToWin, MIN_SETS_TO_WIN);
  assertAtLeast("gamesPerSet", scoringFormat.gamesPerSet, MIN_GAMES_PER_SET);
  assertAtLeast("tiebreakPoints", scoringFormat.tiebreakPoints, MIN_TIEBREAK_POINTS);
}
