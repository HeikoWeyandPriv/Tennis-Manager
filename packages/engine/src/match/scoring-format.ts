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

/**
 * The predefined "Standard" variant: two winning sets, six games, tiebreak to seven.
 * Fixed rule values, not balancing values (docs/architecture/code-conventions.md, §4).
 */
export const STANDARD_SCORING_FORMAT: ScoringFormat = {
  setsToWin: 2,
  gamesPerSet: 6,
  tiebreakPoints: 7,
};

// Minimum values from docs/design/01-match-loop.md ("Zählformat").
const MIN_SETS_TO_WIN = 1;
const MIN_GAMES_PER_SET = 1;
// Below 3 tiebreak points the "level from tiebreak points minus 2" rule would
// already apply at 0:0.
const MIN_TIEBREAK_POINTS = 3;

function assertAtLeast(name: string, value: unknown, min: number): void {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min) {
    throw new Error(
      `Invalid scoring format: ${name} is ${String(value)}, expected an integer >= ${String(min)}.`,
    );
  }
}

/**
 * Throws unless the scoring format meets the minimum values of the design.
 * Takes `unknown` because the configuration may come from JSON.
 */
export function assertValidScoringFormat(scoringFormat: unknown): void {
  if (typeof scoringFormat !== "object" || scoringFormat === null) {
    throw new Error(
      `Invalid scoring format ${String(scoringFormat)}: expected an object with three parameters.`,
    );
  }
  // Reflect.get reads a field of an unknown object without an `as` cast.
  const field = (name: keyof ScoringFormat): unknown => Reflect.get(scoringFormat, name);
  assertAtLeast("setsToWin", field("setsToWin"), MIN_SETS_TO_WIN);
  assertAtLeast("gamesPerSet", field("gamesPerSet"), MIN_GAMES_PER_SET);
  assertAtLeast("tiebreakPoints", field("tiebreakPoints"), MIN_TIEBREAK_POINTS);
}
