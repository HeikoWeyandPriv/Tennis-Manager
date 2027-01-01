/**
 * German report of the real data: every target from docs/design/balancing.md next to the value
 * from the data and the number of cases behind it (issue #204). Readable without the code.
 */
import {
  LEVELS,
  POINT_SHARES,
  RALLY,
  rankPairingKey,
  SERVE,
  WIN_RATES,
} from "../mass-test/benchmarks.ts";
import type { Level } from "../mass-test/benchmarks.ts";
import { LEVEL_LABELS, RANK_LABELS } from "../mass-test/figures.ts";
import { COMMON_RANK_PAIRINGS, RANK_RANGES } from "../mass-test/pairings.ts";
import type { MatchCounts } from "./count-matches.ts";
import type { Share } from "./share.ts";
import { FIRST_YEAR, MATCH_SOURCE, SOURCES } from "./sources.ts";
import type { ChartedCounts, Source } from "./sources.ts";

export type RealDataFigure = {
  readonly label: string;
  /** Percent or a plain number; `null` if the data holds no case. */
  readonly value: number | null;
  readonly target: number | undefined;
  /** Digits after the comma of the target in the document. */
  readonly digits: 0 | 1;
  /** Cases behind the value, e.g. matches. */
  readonly cases: number;
};
export type RealDataGroup = {
  readonly title: string;
  readonly note: string;
  /** What the cases are, e.g. "Matches". */
  readonly caseLabel: string;
  readonly figures: readonly RealDataFigure[];
};

const PERCENT = 100;
const average = ({ part, whole }: Share): number | null => (whole === 0 ? null : part / whole);
const percent = ({ part, whole }: Share): number | null =>
  whole === 0 ? null : (PERCENT * part) / whole;

const LEVEL_IDS = ["itf", "challenger", "atp"] as const satisfies readonly Level[];

function pairingGroups({ pairings }: MatchCounts): RealDataGroup[] {
  const entries = COMMON_RANK_PAIRINGS.flatMap(([better, worse]) => {
    const key = rankPairingKey(better, worse);
    const counts = pairings.get(key);
    const label = `${RANK_LABELS[better]} gegen ${RANK_LABELS[worse]}`;
    return counts === undefined ? [] : [{ key, label, counts }];
  });
  return [
    {
      title: "Siegquoten nach Rang",
      note: "Anteil der Matches in Prozent, die der besser platzierte Spieler gewinnt (zwei Gewinnsätze).",
      caseLabel: "Matches",
      figures: entries.map(({ key, label, counts: { winRate } }) => ({
        label,
        value: percent(winRate),
        target: WIN_RATES.get(key),
        digits: 0,
        cases: winRate.whole,
      })),
    },
    {
      title: "Anteil gewonnener Punkte nach Rang",
      note: "Anteil der Punkte in Prozent, die der besser platzierte Spieler gewinnt (zwei Gewinnsätze). Nicht jedes Match hat Punktzahlen, die ITF-Ebene erst ab etwa 2025.",
      caseLabel: "Matches",
      figures: entries.map(({ key, label, counts: { pointShare, matches } }) => ({
        label,
        value: percent(pointShare),
        target: POINT_SHARES.get(key),
        digits: 1,
        cases: matches,
      })),
    },
  ];
}

function serveGroup({ serve }: MatchCounts): RealDataGroup {
  return {
    title: "Aufschlag nach Rang",
    note: "In Prozent, aus allen Matches des Rangs, auch gegen stärkere und schwächere Gegner.",
    caseLabel: "Matches",
    figures: RANK_RANGES.flatMap((range) => {
      const counts = serve.get(range);
      if (counts === undefined) {
        return [];
      }
      return (
        [
          ["firstServesIn", "1. Aufschlag im Feld"],
          ["secondServesIn", "2. Aufschlag im Feld"],
          ["firstServePointsWon", "Punkte nach 1. Aufschlag"],
          ["secondServePointsWon", "Punkte nach 2. Aufschlag"],
        ] as const
      ).map(([key, label]): RealDataFigure => ({
        label: `${RANK_LABELS[range]}: ${label}`,
        value: percent(counts[key]),
        target: SERVE[range][key],
        digits: 0,
        cases: counts.matches,
      }));
    }),
  };
}

function levelGroup({ levels }: MatchCounts): RealDataGroup {
  return {
    title: "Ebenen",
    note: "Anteile in Prozent, nach Turnier. Challenger mit Qualifikation, ATP ohne. Punkte je Match nur bei zwei Gewinnsätzen.",
    caseLabel: "Matches",
    figures: LEVEL_IDS.flatMap((level) => {
      const counts = levels[level];
      const shares = (
        [
          ["servePointsWon", "Punkte bei eigenem Aufschlag", 1],
          ["serviceGamesHeld", "Gehaltene Aufschlagspiele", 0],
          ["aces", "Asse je Aufschlagpunkt", 1],
          ["doubleFaults", "Doppelfehler je Aufschlagpunkt", 1],
        ] as const
      ).map(([key, label, digits]): RealDataFigure => ({
        label: `${LEVEL_LABELS[level]}: ${label}`,
        value: percent(counts[key]),
        target: LEVELS[level][key],
        digits,
        cases: counts.matches,
      }));
      return [
        ...shares,
        {
          label: `${LEVEL_LABELS[level]}: Punkte je Match`,
          value: average(counts.pointsPerMatch),
          target: LEVELS[level].pointsPerMatch,
          digits: 0,
          cases: counts.pointsPerMatch.whole,
        },
      ];
    }),
  };
}

function rallyGroup({ matches, rallies }: ChartedCounts): RealDataGroup {
  const { returnDepth } = rallies;
  const figure = (label: string, share: Share, target: number): RealDataFigure => ({
    label,
    value: percent(share),
    target,
    digits: 0,
    cases: share.whole,
  });
  return {
    title: "Ballwechsel",
    note:
      `Anteile in Prozent, aus ${formatCount(matches)} Matches, fast nur von der ATP-Ebene. ` +
      `${formatCount(rallies.skipped)} Punkte ohne lesbaren Code sind nicht gezählt.`,
    caseLabel: "Punkte oder Schläge",
    figures: [
      {
        label: "Schläge im Schnitt",
        value: average(rallies.length),
        target: RALLY.length,
        digits: 1,
        cases: rallies.length.whole,
      },
      figure("Punkte nach höchstens 4 Schlägen", rallies.shortPoints, RALLY.shortPoints),
      figure("Winner einschließlich Asse", rallies.winnersWithAces, RALLY.winnersWithAces),
      figure("Erzwungene Fehler", rallies.forcedErrors, RALLY.forcedErrors),
      figure("Unerzwungene Fehler", rallies.unforcedErrors, RALLY.unforcedErrors),
      figure("Punkte mit Netzangriff", rallies.netAttackPoints, RALLY.netAttackPoints),
      figure("Stopps, die direkt Winner sind", rallies.dropShotWinners, RALLY.dropShotWinners),
      figure(
        "Returns im Feld: im Aufschlagfeld",
        returnDepth.serviceBox,
        RALLY.returnDepth.serviceBox,
      ),
      figure(
        "Returns im Feld: dahinter bis 91,5 dm vom Netz",
        returnDepth.middle,
        RALLY.returnDepth.middle,
      ),
      figure("Returns im Feld: bis zur Grundlinie", returnDepth.deep, RALLY.returnDepth.deep),
    ],
  };
}

export const realDataGroups = (matches: MatchCounts, charted: ChartedCounts): RealDataGroup[] => [
  ...pairingGroups(matches),
  serveGroup(matches),
  levelGroup(matches),
  rallyGroup(charted),
];

/** More digits than the target, so that a rounding difference is visible. */
const EXTRA_DIGITS = 1;
const NO_VALUE = "–";

const formatNumber = (value: number, digits: number): string =>
  value.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const formatCount = (value: number): string => formatNumber(value, 0);

function formatDifference(difference: number, digits: number): string {
  const text = formatNumber(Math.abs(difference), digits);
  const sign = text === formatNumber(0, digits) ? "±" : difference > 0 ? "+" : "−";
  return `${sign}${text}`;
}

/** Whether the value, rounded like the target in the document, is the target. */
export const isConfirmed = ({ value, target, digits }: RealDataFigure): boolean =>
  value !== null && target !== undefined && value.toFixed(digits) === target.toFixed(digits);

function figureCells(figure: RealDataFigure): string[] {
  const { label, value, target, digits, cases } = figure;
  const valueDigits = digits + EXTRA_DIGITS;
  const isComparable = value !== null && target !== undefined;
  return [
    label,
    target === undefined ? NO_VALUE : formatNumber(target, digits),
    value === null ? NO_VALUE : formatNumber(value, valueDigits),
    isComparable ? formatDifference(value - target, valueDigits) : NO_VALUE,
    isComparable ? (isConfirmed(figure) ? "bestätigt" : "**weicht ab**") : NO_VALUE,
    formatCount(cases),
  ];
}

function table(header: readonly string[], rows: readonly (readonly string[])[]): string {
  const line = (cells: readonly string[]): string => `| ${cells.join(" | ")} |`;
  return [line(header), line(header.map(() => "---")), ...rows.map(line)].join("\n");
}

const SHORT_COMMIT_LENGTH = 7;
const shortCommit = (commit: string): string => commit.slice(0, SHORT_COMMIT_LENGTH);

function sourceLines(source: Source, commit: string | null): string[] {
  const expected = `${shortCommit(source.commit)} vom ${source.date}`;
  const state =
    commit === source.commit
      ? `Datenstand ${expected}`
      : commit === null
        ? `**Warnung:** Datenstand unbekannt; die Sollwerte stammen aus ${expected}`
        : `**Warnung:** Datenstand ${shortCommit(commit)}; die Sollwerte stammen aus ${expected}`;
  return [`- ${source.title}, ${source.url}`, `  - ${state}`];
}

/** `commits` holds the state of the sources in the order of `SOURCES`. */
export function formatRealData(
  groups: readonly RealDataGroup[],
  commits: readonly (string | null)[],
): string {
  const figures = groups.flatMap((group) => group.figures);
  const confirmed = figures.filter(isConfirmed).length;
  return [
    "# Zielgrößen aus echten Daten",
    `Herren, Hartplatz, ab ${String(FIRST_YEAR)}. Ränge und Ebenen: nur zu Ende gespielte Matches bis zum Datenstand vom ${MATCH_SOURCE.date}, ohne Davis Cup. Ballwechsel: alle erfassten Matches, auch Davis Cup und Aufgaben.`,
    `**${String(confirmed)} von ${String(figures.length)} Sollwerten bestätigt.** „Weicht ab“ heißt: Gerundet wie in \`docs/design/balancing.md\` ergibt sich ein anderer Wert.`,
    ...groups.flatMap(({ title, note, caseLabel, figures: rows }) => [
      `## ${title}`,
      note,
      table(
        ["Kennzahl", "Soll", "Ergebnis", "Abweichung", "Urteil", caseLabel],
        rows.map(figureCells),
      ),
    ]),
    "## Quellen",
    SOURCES.flatMap((source, index) => sourceLines(source, commits[index] ?? null)).join("\n"),
    "Lizenz beider Quellen: CC BY-NC-SA 4.0, nur nicht-kommerzielle Nutzung (https://creativecommons.org/licenses/by-nc-sa/4.0/)",
  ].join("\n\n");
}
