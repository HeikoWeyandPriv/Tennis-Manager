/**
 * Figures (Kennzahlen) of the mass test: which counts they come from, their target and how
 * much they vary by chance. See docs/design/balancing.md ("Zielgrößen", "Massentest").
 */
import { attributeNames, createEvenPlayer } from "@tennis-manager/config";
import type { AttributeName, RankRange } from "@tennis-manager/config";
import type { PlayerId, ShotType } from "@tennis-manager/engine";
import { SHOT_TYPE_LABEL } from "@tennis-manager/match-text";
import {
  ARCHETYPE_WIN_RATE,
  LEVELS,
  POINT_SHARES,
  RALLY,
  rankPairingKey,
  SERVE,
  TOLERANCES,
  WIN_RATES,
} from "./benchmarks.ts";
import type { Level, Tolerance } from "./benchmarks.ts";
import {
  ATTRIBUTE_BASE_STRENGTH,
  COMMON_RANK_PAIRINGS,
  PAIRINGS,
  PASSES,
  RANK_RANGES,
} from "./pairings.ts";
import type { Archetype, Pairing, Pass } from "./pairings.ts";
import type { PairingResult } from "./play.ts";
import type { PlayerTally, Tally } from "./tally.ts";

export type FigureGroup =
  | "winRates"
  | "pointShares"
  | "serve"
  | "levels"
  | "rallies"
  | "shotTypes"
  | "archetypes"
  | "attributeWins"
  | "attributePoints";

export type Benchmark = { readonly target: number; readonly tolerance: Tolerance | null };

/** A share: `part` of `whole`. */
type Share = { readonly part: number; readonly whole: number };
const NOTHING: Share = { part: 0, whole: 0 };
const addShares = (a: Share, b: Share): Share => ({
  part: a.part + b.part,
  whole: a.whole + b.whole,
});

export type Figure = {
  readonly id: string;
  readonly group: FigureGroup;
  /** `null` for figures that do not belong to a pass of the ranks. */
  readonly pass: Pass | null;
  /** German, as it stands in the report. */
  readonly label: string;
  readonly unit: "percent" | "number";
  /** `null`: only measured. */
  readonly benchmark: Benchmark | null;
  /** Its part of a pairing; nothing if the figure is not about it. */
  readonly count: (tally: Tally, pairing: Pairing) => Share;
};

export const RANK_LABELS: { readonly [R in RankRange]: string } = {
  "1-10": "1–10",
  "11-50": "11–50",
  "51-100": "51–100",
  "101-200": "101–200",
  "201-300": "201–300",
  "301-500": "301–500",
  "501-1000": "501–1000",
  over1000: "über 1000",
};
export const LEVEL_LABELS: { readonly [L in Level]: string } = {
  itf: "ITF",
  challenger: "Challenger",
  atp: "ATP",
};
const LEVEL_OF_RANK: { readonly [R in RankRange]: Level } = {
  "1-10": "atp",
  "11-50": "atp",
  "51-100": "atp",
  "101-200": "challenger",
  "201-300": "challenger",
  "301-500": "itf",
  "501-1000": "itf",
  over1000: "itf",
};
const LEVEL_IDS = ["itf", "challenger", "atp"] as const satisfies readonly Level[];
const ARCHETYPE_LABELS: { readonly [A in Archetype]: string } = {
  counterpuncher: "Konterspieler",
  bigServer: "Aufschlagriese",
  artist: "Künstler",
};
export const ATTRIBUTE_LABELS: { readonly [A in AttributeName]: string } = {
  forehand: "Vorhand",
  backhand: "Rückhand",
  power: "Power",
  topspin: "Topspin",
  slice: "Slice",
  dropShot: "Stop",
  lob: "Lob",
  netPlay: "Netzspiel",
  powerServe: "Power-Aufschlag",
  kickServe: "Kick-Aufschlag",
  sliceServe: "Slice-Aufschlag",
  stamina: "Ausdauer",
  quickness: "Schnelligkeit",
  regeneration: "Regeneration",
  mentalStrength: "Mentale Stärke",
  confidence: "Selbstvertrauen",
  gameIntelligence: "Spielintelligenz",
};
const SHOT_TYPES = Object.keys(SHOT_TYPE_LABEL) as readonly ShotType[];

const PLAYERS = ["playerA", "playerB"] as const satisfies readonly PlayerId[];

const matchesWon = (tally: Tally): Share => ({ part: tally.matchesWon, whole: tally.matches });
const pointsWon = (tally: Tally): Share => ({
  part: tally.players.playerA.pointsWon,
  whole: tally.points,
});

/** Both players together, or only those the condition names. */
function sumPlayers(
  tally: Tally,
  share: (player: PlayerTally) => Share,
  isCounted: (id: PlayerId) => boolean = () => true,
): Share {
  return PLAYERS.filter(isCounted)
    .map((id) => share(tally.players[id]))
    .reduce(addShares, NOTHING);
}

function rankFigures(pass: Pass): Figure[] {
  return COMMON_RANK_PAIRINGS.flatMap(([better, worse]): Figure[] => {
    const key = rankPairingKey(better, worse);
    const label = `${RANK_LABELS[better]} gegen ${RANK_LABELS[worse]}`;
    const isOwn = (pairing: Pairing): boolean =>
      pairing.section === "ranks" &&
      pairing.pass === pass &&
      pairing.ranges.playerA === better &&
      pairing.ranges.playerB === worse;
    const target = WIN_RATES.get(key);
    const pointShareTarget = POINT_SHARES.get(key);
    return [
      {
        id: `winRates.${pass}.${key}`,
        group: "winRates",
        pass,
        label,
        unit: "percent",
        benchmark: target === undefined ? null : { target, tolerance: TOLERANCES.winRate },
        count: (tally, pairing) => (isOwn(pairing) ? matchesWon(tally) : NOTHING),
      },
      {
        id: `pointShares.${pass}.${key}`,
        group: "pointShares",
        pass,
        label,
        unit: "percent",
        benchmark:
          pointShareTarget === undefined
            ? null
            : { target: pointShareTarget, tolerance: TOLERANCES.pointShare },
        count: (tally, pairing) => (isOwn(pairing) ? pointsWon(tally) : NOTHING),
      },
    ];
  });
}

const SERVE_SHARES = [
  {
    key: "firstServesIn",
    label: "1. Aufschlag im Feld",
    share: (player: PlayerTally) => ({ part: player.firstServesIn, whole: player.servePoints }),
  },
  {
    key: "secondServesIn",
    label: "2. Aufschlag im Feld",
    share: (player: PlayerTally) => ({
      part: player.secondServePoints - player.doubleFaults,
      whole: player.secondServePoints,
    }),
  },
  {
    key: "firstServePointsWon",
    label: "Punkte nach 1. Aufschlag",
    share: (player: PlayerTally) => ({
      part: player.firstServePointsWon,
      whole: player.firstServesIn,
    }),
  },
  {
    key: "secondServePointsWon",
    label: "Punkte nach 2. Aufschlag",
    share: (player: PlayerTally) => ({
      part: player.secondServePointsWon,
      whole: player.secondServePoints,
    }),
  },
] as const;

function serveFigures(pass: Pass): Figure[] {
  return RANK_RANGES.flatMap((range) =>
    SERVE_SHARES.map(({ key, label, share }): Figure => ({
      id: `serve.${pass}.${range}.${key}`,
      group: "serve",
      pass,
      label: `${RANK_LABELS[range]}: ${label}`,
      unit: "percent",
      benchmark: { target: SERVE[range][key], tolerance: TOLERANCES.serve },
      count: (tally, pairing) =>
        pairing.section === "ranks" && pairing.pass === pass
          ? sumPlayers(tally, share, (id) => pairing.ranges[id] === range)
          : NOTHING,
    })),
  );
}

/** Counts only pairings in which both players belong to the level. */
function onLevel(pass: Pass, level: Level, share: (tally: Tally) => Share): Figure["count"] {
  return (tally, pairing) =>
    pairing.section === "ranks" &&
    pairing.pass === pass &&
    PLAYERS.every((id) => LEVEL_OF_RANK[pairing.ranges[id]] === level)
      ? share(tally)
      : NOTHING;
}

const LEVEL_SHARES = [
  {
    key: "servePointsWon",
    label: "Punkte bei eigenem Aufschlag",
    unit: "percent",
    tolerance: TOLERANCES.serve,
    share: (tally: Tally) =>
      sumPlayers(tally, (player) => ({ part: player.servePointsWon, whole: player.servePoints })),
  },
  {
    key: "serviceGamesHeld",
    label: "Gehaltene Aufschlagspiele",
    unit: "percent",
    tolerance: TOLERANCES.serve,
    share: (tally: Tally) =>
      sumPlayers(tally, (player) => ({
        part: player.serviceGamesHeld,
        whole: player.serviceGames,
      })),
  },
  {
    key: "aces",
    label: "Asse je Aufschlagpunkt",
    unit: "percent",
    tolerance: TOLERANCES.acesAndDoubleFaults,
    share: (tally: Tally) =>
      sumPlayers(tally, (player) => ({ part: player.aces, whole: player.servePoints })),
  },
  {
    key: "doubleFaults",
    label: "Doppelfehler je Aufschlagpunkt",
    unit: "percent",
    tolerance: TOLERANCES.acesAndDoubleFaults,
    share: (tally: Tally) =>
      sumPlayers(tally, (player) => ({ part: player.doubleFaults, whole: player.servePoints })),
  },
  {
    key: "pointsPerMatch",
    label: "Punkte je Match",
    unit: "number",
    // docs/design/balancing.md gives a target but no tolerance.
    tolerance: null,
    share: (tally: Tally) => ({ part: tally.points, whole: tally.matches }),
  },
] as const;

function levelFigures(pass: Pass): Figure[] {
  return LEVEL_IDS.flatMap((level) =>
    LEVEL_SHARES.map(({ key, label, unit, tolerance, share }): Figure => ({
      id: `levels.${pass}.${level}.${key}`,
      group: "levels",
      pass,
      label: `${LEVEL_LABELS[level]}: ${label}`,
      unit,
      benchmark: { target: LEVELS[level][key], tolerance },
      count: onLevel(pass, level, share),
    })),
  );
}

function depthShares(name: "returnDepth" | "rallyDepth"): {
  readonly key: "serviceBox" | "middle" | "deep";
  readonly label: string;
  readonly share: (tally: Tally) => Share;
}[] {
  const share =
    (key: "serviceBox" | "middle" | "deep") =>
    (tally: Tally): Share => {
      const depth = tally[name];
      return { part: depth[key], whole: depth.serviceBox + depth.middle + depth.deep };
    };
  return [
    { key: "serviceBox", label: "im Aufschlagfeld", share: share("serviceBox") },
    { key: "middle", label: "dahinter bis 91,5 dm vom Netz", share: share("middle") },
    { key: "deep", label: "bis zur Grundlinie", share: share("deep") },
  ];
}

const ofPoints =
  (part: (tally: Tally) => number) =>
  (tally: Tally): Share => ({ part: part(tally), whole: tally.points });

function rallyFigures(pass: Pass): Figure[] {
  const atp = (
    key: string,
    label: string,
    target: number | null,
    share: (tally: Tally) => Share,
  ): Figure => ({
    id: `rallies.${pass}.${key}`,
    group: "rallies",
    pass,
    label,
    unit: "percent",
    benchmark: target === null ? null : { target, tolerance: TOLERANCES.rally },
    count: onLevel(pass, "atp", share),
  });
  return [
    ...LEVEL_IDS.map((level): Figure => ({
      id: `rallies.${pass}.length.${level}`,
      group: "rallies",
      pass,
      label: `Schläge im Schnitt (${LEVEL_LABELS[level]})`,
      unit: "number",
      benchmark: { target: RALLY.length, tolerance: TOLERANCES.rallyLength },
      count: onLevel(
        pass,
        level,
        ofPoints((tally) => tally.shots),
      ),
    })),
    atp(
      "shortPoints",
      "Punkte nach höchstens 4 Schlägen",
      RALLY.shortPoints,
      ofPoints((tally) => tally.shortPoints),
    ),
    atp(
      "winnersWithAces",
      "Winner einschließlich Asse",
      RALLY.winnersWithAces,
      ofPoints(({ pointEndings }) => pointEndings.winner + pointEndings.ace),
    ),
    atp(
      "forcedErrors",
      "Erzwungene Fehler",
      RALLY.forcedErrors,
      ofPoints(({ pointEndings }) => pointEndings.forcedError),
    ),
    atp(
      "unforcedErrors",
      "Unerzwungene Fehler",
      RALLY.unforcedErrors,
      ofPoints(({ pointEndings }) => pointEndings.unforcedError),
    ),
    atp(
      "netAttackPoints",
      "Punkte mit Netzangriff",
      RALLY.netAttackPoints,
      ofPoints((tally) => tally.netAttackPoints),
    ),
    atp(
      "dropShotWinners",
      "Stopps, die direkt Winner sind",
      RALLY.dropShotWinners,
      ({ shotTypes: { dropShot } }) => ({ part: dropShot.winners, whole: dropShot.hit }),
    ),
    ...depthShares("returnDepth").map(({ key, label, share }) =>
      atp(`returnDepth.${key}`, `Returns im Feld: ${label}`, RALLY.returnDepth[key], share),
    ),
    // There is no real data for the other shots, so they are only measured.
    ...depthShares("rallyDepth").map(({ key, label, share }) =>
      atp(`rallyDepth.${key}`, `Übrige Schläge im Feld: ${label}`, null, share),
    ),
  ];
}

function shotTypeFigures(pass: Pass): Figure[] {
  return SHOT_TYPES.flatMap((shotType) =>
    (["winners", "errors"] as const).map((key): Figure => ({
      id: `shotTypes.${pass}.${shotType}.${key}`,
      group: "shotTypes",
      pass,
      label: `${SHOT_TYPE_LABEL[shotType]}: ${key === "winners" ? "Winner" : "Fehler"}`,
      unit: "percent",
      benchmark: null,
      count: onLevel(pass, "atp", ({ shotTypes }) => ({
        part: shotTypes[shotType][key],
        whole: shotTypes[shotType].hit,
      })),
    })),
  );
}

const ARCHETYPE_FIGURES = PAIRINGS.flatMap((own): Figure[] =>
  own.section === "archetypes"
    ? [
        {
          id: own.id,
          group: "archetypes",
          pass: null,
          label:
            `${ARCHETYPE_LABELS[own.archetypes.playerA]} gegen ` +
            ARCHETYPE_LABELS[own.archetypes.playerB],
          unit: "percent",
          benchmark: { target: ARCHETYPE_WIN_RATE, tolerance: TOLERANCES.archetypeWinRate },
          count: (tally, pairing) => (pairing.id === own.id ? matchesWon(tally) : NOTHING),
        },
      ]
    : [],
);

export const attributeFigureId = (
  group: "attributeWins" | "attributePoints",
  attribute: AttributeName,
): string => `${group}.${attribute}`;

const ATTRIBUTE_FIGURES = attributeNames(createEvenPlayer(ATTRIBUTE_BASE_STRENGTH)).flatMap(
  (attribute) =>
    (["attributeWins", "attributePoints"] as const).map((group): Figure => ({
      id: attributeFigureId(group, attribute),
      group,
      pass: null,
      label: ATTRIBUTE_LABELS[attribute],
      unit: "percent",
      benchmark: null,
      count: (tally, pairing) => {
        if (pairing.section !== "attributes" || pairing.attribute !== attribute) {
          return NOTHING;
        }
        return group === "attributeWins" ? matchesWon(tally) : pointsWon(tally);
      },
    })),
);

/** All figures in the order of the report. */
export const FIGURES: readonly Figure[] = [
  ...PASSES.flatMap((pass) => [
    ...rankFigures(pass),
    ...serveFigures(pass),
    ...levelFigures(pass),
    ...rallyFigures(pass),
    ...shotTypeFigures(pass),
  ]),
  ...ARCHETYPE_FIGURES,
  ...ATTRIBUTE_FIGURES,
];

/** Measured value; the standard error tells how much it varies by chance. */
export type Measurement = { readonly value: number; readonly standardError: number };
/** By the id of the figure; a figure without any counts is missing. */
export type Measurements = { readonly [figureId: string]: Measurement };

const PERCENT = 100;
const isShareOfMatches = ({ group }: Figure): boolean =>
  group === "winRates" || group === "archetypes" || group === "attributeWins";

/**
 * Standard error of a share of independent cases, e.g. matches won. The two added cases on
 * both sides (Agresti and Coull) keep it above 0 for shares of 0 and 100 percent.
 */
function shareError({ part, whole }: Share): number {
  const total = whole + 4;
  const rate = (part + 2) / total;
  return Math.sqrt((rate * (1 - rate)) / total);
}

/** Standard error from the differences between the batches; 0 if there are none. */
function batchError(ratios: readonly number[]): number {
  if (ratios.length < 2) {
    return 0;
  }
  const mean = ratios.reduce((sum, ratio) => sum + ratio, 0) / ratios.length;
  const squares = ratios.reduce((sum, ratio) => sum + (ratio - mean) ** 2, 0);
  return Math.sqrt(squares / (ratios.length - 1) / ratios.length);
}

/** What the figures need of a result; the raw counts of a saved run hold the same. */
export type CountedPairing = Pick<PairingResult, "pairing" | "batches">;

function measure(figure: Figure, results: readonly CountedPairing[]): Measurement | null {
  const batches: Share[] = [];
  for (const { pairing, batches: tallies } of results) {
    for (const [index, tally] of tallies.entries()) {
      batches[index] = addShares(batches[index] ?? NOTHING, figure.count(tally, pairing));
    }
  }
  const total = batches.reduce(addShares, NOTHING);
  if (total.whole === 0) {
    return null;
  }
  const ratios = batches.filter(({ whole }) => whole > 0).map(({ part, whole }) => part / whole);
  const factor = figure.unit === "percent" ? PERCENT : 1;
  const value = total.part / total.whole;
  let error = isShareOfMatches(figure) ? 0 : batchError(ratios);
  if (error === 0) {
    // Very few matches or a very rare event: the batches cannot show any influence of chance.
    error = figure.unit === "percent" ? shareError(total) : value;
  }
  return { value: value * factor, standardError: error * factor };
}

/** Calculates all figures for which the results hold any counts. */
export function measureAll(results: readonly CountedPairing[]): Measurements {
  const entries = FIGURES.flatMap((figure) => {
    const measurement = measure(figure, results);
    return measurement === null ? [] : [[figure.id, measurement] as const];
  });
  return Object.fromEntries(entries);
}

export type Rating = "met" | "missed" | "warning";

const DISTANCE_DIGITS = 6;

/** Compares a value with its target; `null` without a target or tolerance. */
export function rate(benchmark: Benchmark | null, value: number): Rating | null {
  if (benchmark === null || benchmark.tolerance === null) {
    return null;
  }
  // Without the calculation error of the percentages, so that the limits themselves fit.
  const distance = Number(Math.abs(value - benchmark.target).toFixed(DISTANCE_DIGITS));
  if (distance <= benchmark.tolerance.met) {
    return "met";
  }
  return distance >= benchmark.tolerance.warning ? "warning" : "missed";
}

/** About 95 percent of all differences by chance lie within two standard errors. */
const CHANCE_LIMIT = 2;

/** Whether two measurements differ no more than chance explains. */
export function isWithinChance(a: Measurement, b: Measurement): boolean {
  const error = Math.hypot(a.standardError, b.standardError);
  return Math.abs(a.value - b.value) <= CHANCE_LIMIT * error;
}
