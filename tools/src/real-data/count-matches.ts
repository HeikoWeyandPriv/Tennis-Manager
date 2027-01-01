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
/** Winner and loser of the match, as the columns of the source begin. */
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

/** Retired, not played or broken off: the result says nothing about the strength. */
const UNFINISHED = /RET|W\/?O|DEF|ABN|ABD|UNF|WALKOVER|IN PROGRESS/i;
/** Davis Cup and Olympics: no level of the tour. */
const TEAM_LEVELS = ["D", "O"];
const TWO_SETS_TO_WIN = "3";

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
  winner: RankRange,
  loser: RankRange,
): { readonly pairing: PairingCounts; readonly isBetterWinner: boolean } | null {
  const won = counts.pairings.get(rankPairingKey(winner, loser));
  if (won !== undefined) {
    return { pairing: won, isBetterWinner: true };
  }
  const lost = counts.pairings.get(rankPairingKey(loser, winner));
  return lost === undefined ? null : { pairing: lost, isBetterWinner: false };
}

/**
 * Adds one match. `level` is `null` if the tournament belongs to none of the three levels; the
 * match still counts for the ranks.
 */
export function countMatch(counts: MatchCounts, row: MatchRow, level: Level | null): void {
  if (
    row.surface !== "Hard" ||
    TEAM_LEVELS.includes(row.tourney_level) ||
    row.score === "" ||
    UNFINISHED.test(row.score)
  ) {
    return;
  }
  const winner = rankRangeOf(row.winner_rank);
  const loser = rankRangeOf(row.loser_rank);
  const winnerServe = serveNumbers(row, "w");
  const loserServe = serveNumbers(row, "l");
  const hasTwoSetsToWin = row.best_of === TWO_SETS_TO_WIN;

  for (const [range, serve] of [
    [winner, winnerServe],
    [loser, loserServe],
  ] as const) {
    const serveCounts = range === null ? undefined : counts.serve.get(range);
    if (serveCounts !== undefined && serve !== null) {
      countServe(serveCounts, serve);
    }
  }
  if (level !== null && winnerServe !== null && loserServe !== null) {
    countLevel(counts.levels[level], [winnerServe, loserServe], hasTwoSetsToWin);
  }

  const found =
    winner === null || loser === null || !hasTwoSetsToWin
      ? null
      : findPairing(counts, winner, loser);
  if (found === null) {
    return;
  }
  const { pairing, isBetterWinner } = found;
  countIf(pairing.winRate, isBetterWinner);
  if (winnerServe !== null && loserServe !== null) {
    const points = winnerServe.svpt + loserServe.svpt;
    const winnerPoints = servePointsWon(winnerServe) + loserServe.svpt - servePointsWon(loserServe);
    pairing.matches += 1;
    count(pairing.pointShare, isBetterWinner ? winnerPoints : points - winnerPoints, points);
  }
}
