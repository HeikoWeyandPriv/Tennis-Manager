/**
 * Target values (Zielgrößen) of the mass test. Copy of docs/design/balancing.md, sections
 * "Zielgrößen" to "Designziele" (issue #43); always change both together.
 */
import type { RankRange } from "@tennis-manager/config";

/** Highest distance from the target that still counts as met, and the lowest for a warning. */
export type Tolerance = { readonly met: number; readonly warning: number };

/** In percentage points; the rally length in shots. */
export const TOLERANCES = {
  winRate: { met: 5, warning: 15 },
  /** Narrow: one point more or less is worth about seven points of the win rate. */
  pointShare: { met: 1, warning: 3 },
  /** The goal is a range from 40 to 60 percent and not a single value. */
  archetypeWinRate: { met: 10, warning: 15 },
  serve: { met: 3, warning: 9 },
  acesAndDoubleFaults: { met: 1.5, warning: 4.5 },
  rally: { met: 5, warning: 15 },
  rallyLength: { met: 0.5, warning: 1.5 },
} as const satisfies Readonly<Record<string, Tolerance>>;

/** Percentage of matches the better player wins, by both ranges, see `rankPairingKey`. */
export const WIN_RATES: ReadonlyMap<string, number> = new Map([
  ["1-10.11-50", 74],
  ["1-10.51-100", 79],
  ["1-10.101-200", 81],
  ["11-50.51-100", 62],
  ["11-50.101-200", 67],
  ["51-100.101-200", 59],
  ["51-100.201-300", 69],
  ["51-100.301-500", 76],
  ["101-200.201-300", 61],
  ["101-200.301-500", 67],
  ["101-200.501-1000", 78],
  ["201-300.301-500", 60],
  ["201-300.501-1000", 73],
  ["301-500.501-1000", 66],
  ["301-500.over1000", 83],
  ["501-1000.over1000", 71],
]);

/** Percentage of points the better player wins, by both ranges (issue #204). */
export const POINT_SHARES: ReadonlyMap<string, number> = new Map([
  ["1-10.11-50", 52.8],
  ["1-10.51-100", 53.5],
  ["1-10.101-200", 54],
  ["11-50.51-100", 51.3],
  ["11-50.101-200", 51.9],
  ["51-100.101-200", 51],
  ["51-100.201-300", 52.2],
  ["51-100.301-500", 53.1],
  ["101-200.201-300", 51.3],
  ["101-200.301-500", 52],
  ["101-200.501-1000", 53.4],
  ["201-300.301-500", 51],
  ["201-300.501-1000", 52.5],
  ["301-500.501-1000", 51.8],
  ["301-500.over1000", 54.6],
  ["501-1000.over1000", 53.1],
]);

export const rankPairingKey = (better: RankRange, worse: RankRange): string => `${better}.${worse}`;

export const ARCHETYPE_WIN_RATE = 50;

type ServeBenchmark = {
  readonly firstServesIn: number;
  readonly secondServesIn: number;
  readonly firstServePointsWon: number;
  readonly secondServePointsWon: number;
};

const serveBenchmark = (
  firstServesIn: number,
  secondServesIn: number,
  firstServePointsWon: number,
  secondServePointsWon: number,
): ServeBenchmark => ({
  firstServesIn,
  secondServesIn,
  firstServePointsWon,
  secondServePointsWon,
});

/** Percentages by the rank of the server, in the order of the table in the document. */
export const SERVE: { readonly [R in RankRange]: ServeBenchmark } = {
  "1-10": serveBenchmark(63, 91, 76, 54),
  "11-50": serveBenchmark(62, 90, 74, 51),
  "51-100": serveBenchmark(61, 90, 72, 51),
  "101-200": serveBenchmark(61, 90, 72, 51),
  "201-300": serveBenchmark(61, 90, 71, 50),
  "301-500": serveBenchmark(61, 89, 70, 50),
  "501-1000": serveBenchmark(62, 89, 69, 49),
  over1000: serveBenchmark(61, 87, 65, 46),
};

/** Level of the tournaments (Ebene). */
export type Level = "itf" | "challenger" | "atp";

export const LEVELS: {
  readonly [L in Level]: {
    readonly servePointsWon: number;
    readonly serviceGamesHeld: number;
    readonly aces: number;
    readonly doubleFaults: number;
    readonly pointsPerMatch: number;
  };
} = {
  itf: {
    servePointsWon: 59.8,
    serviceGamesHeld: 72,
    aces: 5,
    doubleFaults: 4.4,
    pointsPerMatch: 134,
  },
  challenger: {
    servePointsWon: 62.4,
    serviceGamesHeld: 77,
    aces: 7.3,
    doubleFaults: 4.3,
    pointsPerMatch: 143,
  },
  atp: {
    servePointsWon: 64.3,
    serviceGamesHeld: 80,
    aces: 8.9,
    doubleFaults: 3.8,
    pointsPerMatch: 147,
  },
};

/** The length is about the same on every level; the rest comes almost only from the ATP. */
export const RALLY = {
  length: 4.7,
  shortPoints: 62,
  winnersWithAces: 31,
  forcedErrors: 33,
  unforcedErrors: 32,
  netAttackPoints: 24,
  dropShotWinners: 21,
  returnDepth: { serviceBox: 25, middle: 44, deep: 31 },
} as const;
