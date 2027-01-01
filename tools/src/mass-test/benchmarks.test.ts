import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { RankRange } from "@tennis-manager/config";
import { TEST_PLAYER_STRENGTHS, TEST_PLAYER_VARIATION } from "@tennis-manager/config";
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
import { RANK_LABELS } from "./figures.ts";
import { RANK_RANGES } from "./pairings.ts";

const DOCUMENT = readFileSync(
  resolve(import.meta.dirname, "../../../docs/design/balancing.md"),
  "utf8",
);

/** Cells of the first table below a heading, without its header. */
function tableBelow(heading: string): string[][] {
  const lines = DOCUMENT.split("\n");
  const start = lines.indexOf(heading);
  expect(start, heading).toBeGreaterThan(-1);
  const first = lines.findIndex((line, index) => index > start && line.startsWith("|"));
  const end = lines.findIndex((line, index) => index > first && !line.startsWith("|"));
  return lines.slice(first + 2, end).map((line) =>
    line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim()),
  );
}
const numbersIn = (text = ""): number[] =>
  (text.match(/\d+(,\d+)?/g) ?? []).map((number) => Number(number.replace(",", ".")));

function rangeOf(label = ""): RankRange {
  const range = RANK_RANGES.find((candidate) => RANK_LABELS[candidate] === label);
  if (range === undefined) {
    throw new Error(`Unknown rank range ${label}.`);
  }
  return range;
}

// The copy in the code and the document must never drift apart.
describe("targets agree with docs/design/balancing.md", () => {
  it("tolerances", () => {
    const rows = tableBelow("### Toleranzen").map(([, met, warning]) => ({
      met: numbersIn(met)[0],
      warning: numbersIn(warning)[0],
    }));
    const { winRate, pointShare, serve, acesAndDoubleFaults, rally, rallyLength } = TOLERANCES;
    expect(rows).toEqual([winRate, pointShare, serve, acesAndDoubleFaults, rally, rallyLength]);
  });

  it("win rates", () => {
    const rows = tableBelow("### Siegquoten nach Rang").map(
      ([better, worse, target]) =>
        [rankPairingKey(rangeOf(better), rangeOf(worse)), numbersIn(target)[0]] as const,
    );
    expect(rows).toEqual([...WIN_RATES]);
  });

  it("point shares", () => {
    const rows = tableBelow("### Anteil gewonnener Punkte nach Rang").map(
      ([better, worse, target]) =>
        [rankPairingKey(rangeOf(better), rangeOf(worse)), numbersIn(target)[0]] as const,
    );
    expect(rows).toEqual([...POINT_SHARES]);
  });

  it("serve", () => {
    const rows = tableBelow("### Aufschlag nach Rang").map(([range, ...cells]) => [
      rangeOf(range),
      cells.map((cell) => numbersIn(cell)[0]),
    ]);
    expect(rows).toEqual(
      RANK_RANGES.map((range) => {
        const { firstServesIn, secondServesIn, firstServePointsWon, secondServePointsWon } =
          SERVE[range];
        return [range, [firstServesIn, secondServesIn, firstServePointsWon, secondServePointsWon]];
      }),
    );
  });

  it("levels", () => {
    const rows = tableBelow("### Ebenen").map(([, ...cells]) =>
      cells.map((cell) => numbersIn(cell)[0]),
    );
    const keys = [
      "servePointsWon",
      "serviceGamesHeld",
      "aces",
      "doubleFaults",
      "pointsPerMatch",
    ] as const;
    expect(rows).toEqual(
      keys.map((key) => [LEVELS.itf[key], LEVELS.challenger[key], LEVELS.atp[key]]),
    );
  });

  it("rallies", () => {
    const rows = tableBelow("### Ballwechsel").map(([, target]) => numbersIn(target));
    const { serviceBox, middle, deep } = RALLY.returnDepth;
    expect(rows).toEqual([
      [RALLY.length],
      [RALLY.shortPoints],
      [RALLY.winnersWithAces],
      [RALLY.forcedErrors, RALLY.unforcedErrors],
      [RALLY.netAttackPoints],
      [RALLY.dropShotWinners],
      [serviceBox, middle, deep],
    ]);
  });

  it("archetypes", () => {
    const goal = tableBelow("### Designziele")[0]?.[1];
    const { met, warning } = TOLERANCES.archetypeWinRate;
    expect(numbersIn(goal)).toEqual([ARCHETYPE_WIN_RATE - met, ARCHETYPE_WIN_RATE + met]);
    const line = DOCUMENT.split("\n").find((text) => text.startsWith("- **Archetypen:** 40"));
    expect(numbersIn(line)).toEqual([40, 60, warning]);
  });

  it("variation of the test players", () => {
    const cells = tableBelow("### Zwei Durchgänge").map(([, value]) => numbersIn(value));
    const { maxDeviation, leftHandedShare, oneHandedBackhandShare, heights } =
      TEST_PLAYER_VARIATION;
    const { usual, short, tall } = heights;
    const percent = (share: number): number => Math.round(share * 100);
    expect(cells).toEqual([
      [maxDeviation],
      [
        percent(1 - short.share - tall.share),
        ...[usual.min, usual.max],
        ...[percent(short.share), short.min, short.max],
        ...[percent(tall.share), tall.min, tall.max],
      ],
      [percent(leftHandedShare)],
      [percent(oneHandedBackhandShare)],
    ]);
  });

  it("strengths of the test players", () => {
    const rows = tableBelow("### Testspieler nach Rang").map(([range, strength]) => [
      rangeOf(range),
      numbersIn(strength)[0],
    ]);
    expect(rows).toEqual(RANK_RANGES.map((range) => [range, TEST_PLAYER_STRENGTHS[range]]));
  });
});
