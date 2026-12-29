/**
 * Report of the mass test in German Markdown: an overview first, then a table per group
 * (docs/design/balancing.md, "Massentest"). It must be readable without knowing the code.
 */
import type { AttributeName } from "@tennis-manager/config";
import { ATTRIBUTE_LABELS, attributeFigureId, FIGURES, isWithinChance, rate } from "./figures.ts";
import type {
  FigureGroup,
  Benchmark,
  Figure,
  Measurement,
  Measurements,
  Rating,
} from "./figures.ts";
import type { RunKind, Run, SavedRun } from "./history.ts";
import { ATTRIBUTE_ADVANTAGE, ATTRIBUTE_BASE_STRENGTH, PASSES } from "./pairings.ts";
import type { Pass } from "./pairings.ts";

/** What a report needs of a run; a section alone has no kind because it is never saved. */
export type ReportedRun = Pick<
  Run,
  "date" | "codeState" | "seed" | "matchesPerPairing" | "note" | "measurements" | "brokenOff"
> & { readonly kind: RunKind | null };

const PASS_TITLES: { readonly [P in Pass]: string } = {
  even: "Durchgang 1: gleichmäßige Spieler",
  varied: "Durchgang 2: Spieler mit gemischten Stärken und Schwächen",
};
const PASS_NAMES: { readonly [P in Pass]: string } = { even: "gleichmäßig", varied: "gemischt" };
const GROUP_TITLES: { readonly [A in FigureGroup]: string } = {
  winRates: "Siegquoten nach Rang",
  pointShares: "Anteil gewonnener Punkte nach Rang",
  serve: "Aufschlag nach Rang",
  levels: "Ebenen",
  rallies: "Ballwechsel",
  shotTypes: "Winner und Fehler je Schlagtyp",
  archetypes: "Archetypen gegeneinander",
  attributeWins: "Siege je Attribut",
  attributePoints: "Punkte je Attribut",
};
const GROUP_NOTES: { readonly [A in FigureGroup]?: string } = {
  winRates: "Anteil der Matches in Prozent, die der besser platzierte Spieler gewinnt.",
  pointShares:
    "Anteil der Punkte in Prozent, die der besser platzierte Spieler gewinnt. Er bewegt sich " +
    "auch dann, wenn die Siegquote nahe 100 % liegt. Der Sollwert folgt mit Issue #204.",
  serve: "In Prozent, aus allen Matches des Rangs.",
  levels: "Anteile in Prozent, nur Matches innerhalb der Ebene.",
  rallies:
    "Anteile in Prozent. Alles außer der Länge gilt für die ATP-Ebene. Als Netzangriff zählt " +
    "ein Lauf nach vorn, der vor der Grundlinie endet.",
  shotTypes: "Anteil an allen Schlägen dieses Typs in Prozent, ATP-Ebene.",
  archetypes: "Anteil der Matches in Prozent, die der zuerst genannte Spieler gewinnt.",
};
const PASS_GROUPS = [
  "winRates",
  "pointShares",
  "serve",
  "levels",
  "rallies",
  "shotTypes",
] as const satisfies readonly FigureGroup[];

const RATING_TEXTS: { readonly [R in Rating]: string } = {
  met: "getroffen",
  missed: "daneben",
  warning: "**Warnung**",
};
const RATINGS = ["met", "missed", "warning"] as const satisfies readonly Rating[];
const KIND_TEXTS: { readonly [K in RunKind]: string } = {
  trial: "Versuch",
  adopted: "übernommen",
};
/** Longest list of outliers or broken-off matches. */
const MAX_LISTED = 10;
const NO_VALUE = "–";

const formatNumber = (value: number): string =>
  value.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function formatChange(now: Measurement, before: Measurement | undefined): string {
  if (before === undefined) {
    return NO_VALUE;
  }
  const change = now.value - before.value;
  const text = formatNumber(Math.abs(change));
  const sign = text === formatNumber(0) ? "±" : change > 0 ? "+" : "−";
  return `${sign}${text}${isWithinChance(now, before) ? " (Zufall)" : ""}`;
}

function table(header: readonly string[], rows: readonly (readonly string[])[]): string {
  const line = (cells: readonly string[]): string => `| ${cells.join(" | ")} |`;
  return [line(header), line(header.map(() => "---")), ...rows.map(line)].join("\n");
}

function figureRow(
  figure: Figure,
  now: Measurements,
  before: Measurements | null,
): readonly string[] | null {
  const measurement = now[figure.id];
  if (measurement === undefined) {
    return null;
  }
  const previous = before?.[figure.id];
  const rating = rate(figure.benchmark, measurement.value);
  return [
    figure.label,
    figure.benchmark === null ? NO_VALUE : formatNumber(figure.benchmark.target),
    formatNumber(measurement.value),
    rating === null ? NO_VALUE : RATING_TEXTS[rating],
    previous === undefined ? NO_VALUE : formatNumber(previous.value),
    formatChange(measurement, previous),
  ];
}

const FIGURE_HEADER = ["Kennzahl", "Soll", "Ergebnis", "Bewertung", "Vergleich", "Änderung"];

function groupSection(
  group: FigureGroup,
  pass: Pass | null,
  heading: string,
  now: Measurements,
  before: Measurements | null,
): string[] {
  const rows = FIGURES.filter((figure) => figure.group === group && figure.pass === pass)
    .map((figure) => figureRow(figure, now, before))
    .filter((row) => row !== null);
  if (rows.length === 0) {
    return [];
  }
  const note = GROUP_NOTES[group];
  return [
    `${heading} ${GROUP_TITLES[group]}`,
    ...(note === undefined ? [] : [note]),
    table(FIGURE_HEADER, rows),
  ];
}

const ATTRIBUTES = Object.keys(ATTRIBUTE_LABELS) as readonly AttributeName[];

/** Both figures of an attribute in one row, the strongest effect first. */
function attributeSection(now: Measurements, before: Measurements | null): string[] {
  const rows = ATTRIBUTES.flatMap((attribute) => {
    const pointsId = attributeFigureId("attributePoints", attribute);
    const winsId = attributeFigureId("attributeWins", attribute);
    const pointShare = now[pointsId];
    const winRate = now[winsId];
    if (pointShare === undefined || winRate === undefined) {
      return [];
    }
    const cells = [
      ATTRIBUTE_LABELS[attribute],
      formatNumber(pointShare.value),
      formatChange(pointShare, before?.[pointsId]),
      formatNumber(winRate.value),
      formatChange(winRate, before?.[winsId]),
    ];
    return [{ pointShare: pointShare.value, cells }];
  });
  if (rows.length === 0) {
    return [];
  }
  rows.sort((a, b) => b.pointShare - a.pointShare);
  const strength = String(ATTRIBUTE_BASE_STRENGTH);
  return [
    "## Wirkung der Attribute",
    `Ein Spieler hat in einem Attribut ${String(ATTRIBUTE_ADVANTAGE)} Punkte mehr, sonst sind ` +
      `beide gleich (alle Werte ${strength}). 50 % heißt: keine Wirkung. Nur gemessen, ohne Sollwert.`,
    table(
      ["Attribut", "Gewonnene Punkte", "Änderung", "Gewonnene Matches", "Änderung"],
      rows.map(({ cells }) => cells),
    ),
  ];
}

type RatedFigure = { readonly figure: Figure; readonly value: number; readonly rating: Rating };

function ratedFigures(measurements: Measurements): RatedFigure[] {
  return FIGURES.flatMap((figure) => {
    const value = measurements[figure.id]?.value;
    const rating = value === undefined ? null : rate(figure.benchmark, value);
    return value === undefined || rating === null ? [] : [{ figure, value, rating }];
  });
}

const groupName = ({ group, pass }: Figure): string =>
  pass === null ? GROUP_TITLES[group] : `${GROUP_TITLES[group]}, ${PASS_NAMES[pass]}`;

function overviewTable(now: Measurements, before: Measurements | null): string {
  const rated = ratedFigures(now);
  // Only figures of this run, so that a section alone is compared with the same section.
  const ratedBefore = ratedFigures(before ?? {}).filter(({ figure }) => figure.id in now);
  const counts = (figures: readonly RatedFigure[], before: readonly RatedFigure[]): string[] =>
    RATINGS.map((rating) => {
      const count = (all: readonly RatedFigure[]): string =>
        String(all.filter((entry) => entry.rating === rating).length);
      return before.length === 0 ? count(figures) : `${count(figures)} (vorher ${count(before)})`;
    });
  const names = [...new Set(rated.map(({ figure }) => groupName(figure)))];
  const inGroup = (all: readonly RatedFigure[], name: string): RatedFigure[] =>
    all.filter(({ figure }) => groupName(figure) === name);
  return table(
    ["Gruppe", "getroffen", "daneben", "Warnung"],
    [
      ...names.map((name) => [name, ...counts(inGroup(rated, name), inGroup(ratedBefore, name))]),
      ["**Gesamt**", ...counts(rated, ratedBefore)],
    ],
  );
}

/** Distance from the target as a multiple of the limit for a warning. */
function outlierSize(benchmark: Benchmark | null, value: number): number {
  return benchmark === null || benchmark.tolerance === null
    ? 0
    : Math.abs(value - benchmark.target) / benchmark.tolerance.warning;
}

function outlierSection(now: Measurements): string[] {
  const outliers = ratedFigures(now)
    .filter(({ rating }) => rating !== "met")
    .map((entry) => ({ ...entry, size: outlierSize(entry.figure.benchmark, entry.value) }))
    .sort((a, b) => b.size - a.size)
    .slice(0, MAX_LISTED)
    .map(
      ({ figure, value }) =>
        `- ${groupName(figure)} – ${figure.label}: ${formatNumber(value)} statt ` +
        formatNumber(figure.benchmark?.target ?? 0),
    );
  return outliers.length === 0 ? [] : ["### Größte Ausreißer", outliers.join("\n")];
}

function formatDate(date: string): string {
  const [day = "", time = ""] = date.split("T");
  return `${day.split("-").reverse().join(".")}, ${time.slice(0, 5)} Uhr (UTC)`;
}

function headerLines(run: ReportedRun, comparison: SavedRun | null): string {
  const { kind, date, codeState, seed, matchesPerPairing, note } = run;
  const code =
    codeState === null
      ? "unbekannt"
      : `${codeState.commit.slice(0, 7)}${codeState.hasUncommittedChanges ? ", mit nicht festgeschriebenen Änderungen" : ""}`;
  return [
    `- **Art:** ${kind === null ? "nicht gespeichert" : KIND_TEXTS[kind]}`,
    `- **Datum:** ${formatDate(date)}`,
    `- **Code-Stand:** ${code}`,
    `- **Seed:** ${String(seed)}, ${matchesPerPairing.toLocaleString("de-DE")} Matches je Paarung`,
    `- **Notiz:** ${note ?? "keine"}`,
    `- **Vergleich mit:** ${comparison === null ? "nichts, noch kein übernommener Lauf" : comparison.name}`,
  ].join("\n");
}

function brokenOffSection({ brokenOff }: ReportedRun): string[] {
  if (brokenOff.length === 0) {
    return ["**Abgebrochene Matches:** keine"];
  }
  const shown = brokenOff.slice(0, MAX_LISTED);
  const rest = brokenOff.length - shown.length;
  return [
    `**Abgebrochene Matches:** ${String(brokenOff.length)}. Sie zählen in keiner Kennzahl mit.`,
    [
      ...shown.map(
        ({ pairing, seed, message }) => `- ${pairing}, Seed ${String(seed)}: ${message}`,
      ),
      ...(rest === 0 ? [] : [`- und ${String(rest)} weitere`]),
    ].join("\n"),
  ];
}

const LEGEND =
  "**Bewertung:** getroffen, daneben und Warnung nach den Toleranzen in " +
  "`docs/design/balancing.md`. **(Zufall):** Die Änderung liegt im Rahmen des Zufalls und sagt " +
  "nichts aus.";

function overviewBlocks(run: ReportedRun, comparison: SavedRun | null): string[] {
  const now = run.measurements;
  const before = comparison?.run.measurements ?? null;
  return [
    "# Massentest",
    headerLines(run, comparison),
    "## Übersicht",
    ...(ratedFigures(now).length === 0
      ? ["Keine Kennzahl mit Sollwert in diesem Lauf."]
      : [overviewTable(now, before), ...outlierSection(now)]),
    ...brokenOffSection(run),
  ];
}

const joinBlocks = (blocks: readonly string[]): string => `${blocks.join("\n\n")}\n`;

/** Head and overview only, for the console after a complete run. */
export function formatOverview(run: ReportedRun, comparison: SavedRun | null): string {
  return joinBlocks(overviewBlocks(run, comparison));
}

/** The whole report. */
export function formatReport(run: ReportedRun, comparison: SavedRun | null): string {
  const now = run.measurements;
  const before = comparison?.run.measurements ?? null;
  const passBlocks = PASSES.flatMap((pass) => {
    const groups = PASS_GROUPS.flatMap((group) => groupSection(group, pass, "###", now, before));
    return groups.length === 0 ? [] : [`## ${PASS_TITLES[pass]}`, ...groups];
  });
  return joinBlocks([
    ...overviewBlocks(run, comparison),
    LEGEND,
    ...passBlocks,
    ...groupSection("archetypes", null, "##", now, before),
    ...attributeSection(now, before),
  ]);
}
