/**
 * Counts the match results of the real data: win rates, point shares, serve and levels
 * (docs/design/balancing.md, "Zielgrößen"; issue #204).
 */
import type { RankRange } from "@tennis-manager/config";
import type { Level } from "../mass-test/benchmarks.ts";
import { rankPairingKey } from "../mass-test/benchmarks.ts";
import { COMMON_RANK_PAIRINGS, RANK_RANGES } from "../mass-test/pairings.ts";
import type { Row } from "./csv.ts";
import { count, countIf, emptyShare } from "./share.ts";
import type { Share } from "./share.ts";

const SERVE_COLUMNS = [
  "ace",
  "df",
  "svpt",
  "1stIn",
  "1stWon",
  "2ndWon",
  "SvGms",
  "bpSaved",
  "bpFaced",
] as const;
type ServeColumn = (typeof SERVE_COLUMNS)[number];
/** Winning and losing player, as the columns of the source begin. */
type Side = "w" | "l";

export const MATCH_COLUMNS = [
  "surface",
  "tourney_level",
  "score",
  "best_of",
  "winner_rank",
  "loser_rank",
  ...SERVE_COLUMNS.map((column) => `w_${column}` as const),
  ...SERVE_COLUMNS.map((column) => `l_${column}` as const),
] as const;
export type MatchRow = Row<(typeof MATCH_COLUMNS)[number]>;

export type ServeCounts = {
  /** Matches of players in this range, with the numbers of their serve. */
  matches: number;
  readonly firstServesIn: Share;
  readonly secondServesIn: Share;
  readonly firstServePointsWon: Share;
  readonly secondServePointsWon: Share;
};
export type LevelCounts = {
  matches: number;
  readonly servePointsWon: Share;
  readonly serviceGamesHeld: Share;
  readonly aces: Share;
  readonly doubleFaults: Share;
  /** Only matches with two sets to win. */
  readonly pointsPerMatch: Share;
};
/** `matches` counts the matches behind the points; not every match has them. */
export type PairingCounts = {
  readonly winRate: Share;
  readonly pointShare: Share;
  matches: number;
};

export type MatchCounts = {
  readonly pairings: ReadonlyMap<string, PairingCounts>;
  readonly serve: ReadonlyMap<RankRange, ServeCounts>;
  readonly levels: { readonly [L in Level]: LevelCounts };
};

const emptyLevel = (): LevelCounts => ({
  matches: 0,
  servePointsWon: emptyShare(),
  serviceGamesHeld: emptyShare(),
  aces: emptyShare(),
  doubleFaults: emptyShare(),
  pointsPerMatch: emptyShare(),
});

export const emptyMatchCounts = (): MatchCounts => ({
  pairings: new Map(
    COMMON_RANK_PAIRINGS.map(([better, worse]) => [
      rankPairingKey(better, worse),
      { winRate: emptyShare(), pointShare: emptyShare(), matches: 0 },
    ]),
  ),
  serve: new Map(
    RANK_RANGES.map((range) => [
      range,
      {
        matches: 0,
        firstServesIn: emptyShare(),
        secondServesIn: emptyShare(),
        firstServePointsWon: emptyShare(),
        secondServePointsWon: emptyShare(),
      },
    ]),
  ),
  levels: { itf: emptyLevel(), challenger: emptyLevel(), atp: emptyLevel() },
});

/** The range a rank belongs to; `null` for players without a rank. */
export function rankRangeOf(text: string): RankRange | null {
  const rank = Number(text);
  if (text === "" || !(rank >= 1)) {
    return null;
  }
  // "over1000" has no upper limit and is the last one.
  return RANK_RANGES.find((range) => rank <= Number(range.split("-")[1] ?? Infinity)) ?? null;
}

/** Davis Cup: no level of the tour. The Olympics count like any other tournament. */
const TEAM_LEVEL = "D";
const TWO_SETS_TO_WIN = 2;

/** One set from the view of the winning player, e.g. `7-6(4)`; `[10-7]` is a match tiebreak. */
const SET = /^(\[?)(\d+)-(\d+)(?:\(\d+\))?\]?$/;
/** Games that win a set, and those that win it by a tiebreak. */
const USUAL_SET = { games: 6, tiebreakGames: 7 };
/** The NextGen Finals play a tiebreak at 3:3. */
const SHORT_SET = { games: 4, tiebreakGames: 4 };

/** Whether the set was played to its end. */
function isSetFinished(
  more: number,
  less: number,
  { games, tiebreakGames }: typeof SHORT_SET,
): boolean {
  return (more >= games && more - less >= 2) || (more === tiebreakGames && more - less === 1);
}

/**
 * Sets the winning player won, or `null` if the match was not played to its end. The source does
 * not mark every retirement with a word: many scores on the ITF level just stop, e.g. `6-4 0-0`.
 */
export function setsToWinOf(score: string, bestOf: string): number | null {
  let won = 0;
  let lost = 0;
  let format: typeof SHORT_SET | null = null;
  for (const text of score.trim().split(/\s+/)) {
    const parts = SET.exec(text);
    if (parts === null) {
      return null;
    }
    const [own, other] = [Number(parts[2]), Number(parts[3])];
    const more = Math.max(own, other);
    // All sets have the format of the first one, so `6-4 4-2` was broken off.
    format ??= more <= SHORT_SET.games ? SHORT_SET : USUAL_SET;
    if (parts[1] === "" && !isSetFinished(more, Math.min(own, other), format)) {
      return null;
    }
    won += own > other ? 1 : 0;
    lost += own > other ? 0 : 1;
  }
  // The sets count and not `best_of`: it is 3 for the NextGen Finals, which play up to 5 sets.
  const isWon = won > lost && won >= (Number(bestOf) + 1) / 2;
  return isWon ? won : null;
}

type ServeNumbers = { readonly [C in ServeColumn]: number };

/** `null` if the source has no serve numbers for this match. */
function serveNumbers(row: MatchRow, side: Side): ServeNumbers | null {
  const numbers: ServeNumbers = {
    ace: Number(row[`${side}_ace`]),
    df: Number(row[`${side}_df`]),
    svpt: Number(row[`${side}_svpt`]),
    "1stIn": Number(row[`${side}_1stIn`]),
    "1stWon": Number(row[`${side}_1stWon`]),
    "2ndWon": Number(row[`${side}_2ndWon`]),
    SvGms: Number(row[`${side}_SvGms`]),
    bpSaved: Number(row[`${side}_bpSaved`]),
    bpFaced: Number(row[`${side}_bpFaced`]),
  };
  return numbers.svpt > 0 ? numbers : null;
}

const servePointsWon = (serve: ServeNumbers): number => serve["1stWon"] + serve["2ndWon"];

function countServe(counts: ServeCounts, serve: ServeNumbers): void {
  const secondServes = serve.svpt - serve["1stIn"];
  counts.matches += 1;
  count(counts.firstServesIn, serve["1stIn"], serve.svpt);
  count(counts.secondServesIn, secondServes - serve.df, secondServes);
  count(counts.firstServePointsWon, serve["1stWon"], serve["1stIn"]);
  count(counts.secondServePointsWon, serve["2ndWon"], secondServes);
}

function countLevel(
  counts: LevelCounts,
  serves: readonly [ServeNumbers, ServeNumbers],
  hasTwoSetsToWin: boolean,
): void {
  counts.matches += 1;
  for (const serve of serves) {
    count(counts.servePointsWon, servePointsWon(serve), serve.svpt);
    // Every break point that was not saved is a lost service game.
    count(counts.serviceGamesHeld, serve.SvGms - (serve.bpFaced - serve.bpSaved), serve.SvGms);
    count(counts.aces, serve.ace, serve.svpt);
    count(counts.doubleFaults, serve.df, serve.svpt);
  }
  if (hasTwoSetsToWin) {
    count(counts.pointsPerMatch, serves[0].svpt + serves[1].svpt, 1);
  }
}

/** The pairing in both directions: who of the two is the better one. */
function findPairing(
  counts: MatchCounts,
  winningRange: RankRange,
  losingRange: RankRange,
): { readonly pairing: PairingCounts; readonly hasBetterPlayerWon: boolean } | null {
  const won = counts.pairings.get(rankPairingKey(winningRange, losingRange));
  if (won !== undefined) {
    return { pairing: won, hasBetterPlayerWon: true };
  }
  const lost = counts.pairings.get(rankPairingKey(losingRange, winningRange));
  return lost === undefined ? null : { pairing: lost, hasBetterPlayerWon: false };
}

/**
 * Adds one match. `level` is `null` if the tournament belongs to none of the three levels; the
 * match still counts for the ranks.
 */
export function countMatch(counts: MatchCounts, row: MatchRow, level: Level | null): void {
  const setsToWin = setsToWinOf(row.score, row.best_of);
  if (row.surface !== "Hard" || row.tourney_level === TEAM_LEVEL || setsToWin === null) {
    return;
  }
  const winningRange = rankRangeOf(row.winner_rank);
  const losingRange = rankRangeOf(row.loser_rank);
  const winningServe = serveNumbers(row, "w");
  const losingServe = serveNumbers(row, "l");
  const hasTwoSetsToWin = setsToWin === TWO_SETS_TO_WIN;

  for (const [range, serve] of [
    [winningRange, winningServe],
    [losingRange, losingServe],
  ] as const) {
    const serveCounts = range === null ? undefined : counts.serve.get(range);
    if (serveCounts !== undefined && serve !== null) {
      countServe(serveCounts, serve);
    }
  }
  if (level !== null && winningServe !== null && losingServe !== null) {
    countLevel(counts.levels[level], [winningServe, losingServe], hasTwoSetsToWin);
  }

  const found =
    winningRange === null || losingRange === null || !hasTwoSetsToWin
      ? null
      : findPairing(counts, winningRange, losingRange);
  if (found === null) {
    return;
  }
  const { pairing, hasBetterPlayerWon } = found;
  countIf(pairing.winRate, hasBetterPlayerWon);
  if (winningServe !== null && losingServe !== null) {
    const points = winningServe.svpt + losingServe.svpt;
    const winningPoints =
      servePointsWon(winningServe) + losingServe.svpt - servePointsWon(losingServe);
    pairing.matches += 1;
    count(pairing.pointShare, hasBetterPlayerWon ? winningPoints : points - winningPoints, points);
  }
}
