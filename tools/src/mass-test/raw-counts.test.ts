import { describe, expect, it } from "vitest";
import { measureAll } from "./figures.ts";
import type { CountedPairing } from "./figures.ts";
import { PAIRINGS } from "./pairings.ts";
import { fromRawCounts, toRawCounts } from "./raw-counts.ts";
import type { RawCounts } from "./raw-counts.ts";
import { emptyTally } from "./tally.ts";
import type { Tally } from "./tally.ts";

/** Invented tally in which every counter has another value, so that no mix-up stays hidden. */
function filledTally(start: number): Tally {
  let next = start;
  return JSON.parse(JSON.stringify(emptyTally()), (_, value: unknown) => {
    if (typeof value !== "number") {
      return value;
    }
    next += 1;
    return next;
  }) as Tally;
}
const RESULTS: CountedPairing[] = PAIRINGS.map((pairing, index) => ({
  pairing,
  batches: [0, 1, 2].map((batch) => filledTally(1000 * index + 137 * batch ** 2)),
}));
const ID = PAIRINGS[0]?.id ?? "";

/** Raw counts of the first pairing, changed as in a damaged or foreign file. */
function changedCounts(change: (counts: Record<string, unknown>) => void): RawCounts {
  const rawCounts = JSON.parse(JSON.stringify(toRawCounts(RESULTS.slice(0, 1)))) as Record<
    string,
    Record<string, unknown>
  >;
  change(rawCounts[ID] ?? {});
  return rawCounts as unknown as RawCounts;
}

describe("toRawCounts", () => {
  it("lists the values of all batches for every counter", () => {
    const batches = [1, 2].map((aces) => {
      const tally = emptyTally();
      tally.points = 10 * aces;
      tally.players.playerB.aces = aces;
      return tally;
    });
    const counts = toRawCounts(RESULTS.slice(0, 1).map((result) => ({ ...result, batches })))[ID];
    expect(counts).toMatchObject({
      points: [10, 20],
      players: { playerA: { aces: [0, 0] }, playerB: { aces: [1, 2] } },
    });
  });
});

describe("fromRawCounts", () => {
  it("gives back every counter of all pairings, also from a file", () => {
    const stored = JSON.parse(JSON.stringify(toRawCounts(RESULTS))) as RawCounts;
    expect(fromRawCounts(stored)).toEqual(RESULTS);
  });

  it("leads to exactly the same figures and standard errors", () => {
    const measurements = measureAll(RESULTS);
    expect(Object.keys(measurements).length).toBeGreaterThan(200);
    expect(measureAll(fromRawCounts(toRawCounts(RESULTS)))).toEqual(measurements);
  });

  it("rejects an unknown pairing", () => {
    const rawCounts = { unknown: toRawCounts(RESULTS)[ID] } as RawCounts;
    expect(() => fromRawCounts(rawCounts)).toThrow("unknown pairing unknown");
  });

  it.each([
    ["a missing counter", "points", undefined, `per batch in ${ID}.points,`],
    ["a counter with too few batches", "points", [1, 2], `per batch in ${ID}.points,`],
    ["a counter with too many batches", "points", [1, 2, 3, 4], `per batch in ${ID}.points,`],
    ["something else than numbers", "points", [1, null, 3], `per batch in ${ID}.points,`],
    ["no matches", "matches", undefined, `every batch in ${ID}.matches.`],
    ["an empty list of matches", "matches", [], `every batch in ${ID}.matches.`],
    ["matches with too few batches", "matches", [1, 2], `per batch in ${ID}.matchesWon,`],
    ["a missing group of counters", "players", undefined, `group of counters in ${ID}.players.`],
    [
      "a list instead of a group",
      "pointEndings",
      [1, 2, 3],
      `group of counters in ${ID}.pointEndings.`,
    ],
    ["a missing counter in a group", "returnDepth", { deep: [1, 2, 3] }, "returnDepth.serviceBox,"],
  ])("rejects %s", (_, key, value, place) => {
    const rawCounts = changedCounts((counts) => {
      counts[key] = value;
    });
    expect(() => fromRawCounts(rawCounts)).toThrow(place);
  });
});
