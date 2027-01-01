import { describe, expect, it } from "vitest";
import { BALANCING } from "@tennis-manager/config";
import { PAIRINGS } from "./pairings.ts";
import type { Pairing } from "./pairings.ts";
import { matchSeed, playPairing } from "./play.ts";

const VARIED = PAIRINGS.find(({ id }) => id === "ranks.varied.201-300.301-500")!;
const ONE_SHOT = { ...BALANCING, maxShotsPerPoint: 1 };
const OPTIONS = { seed: 5, matches: 30, balancing: BALANCING };

describe("playPairing", () => {
  it("spreads all matches over 20 batches", () => {
    // One more than batches, so that they have different sizes.
    const { batches, brokenOff } = playPairing(VARIED, { ...OPTIONS, matches: 21 });
    expect(batches.map(({ matches }) => matches)).toEqual([2, ...Array<number>(19).fill(1)]);
    expect(brokenOff).toEqual([]);
  });

  it("repeats its results for the same seed only", () => {
    // Few matches: whole ones are slow and came close to the time limit in the CI (issue #225).
    const options = { ...OPTIONS, matches: 2 };
    const first = playPairing(VARIED, options);
    expect(playPairing(VARIED, options).batches).toEqual(first.batches);
    expect(playPairing(VARIED, { ...options, seed: 6 }).batches).not.toEqual(first.batches);
  });

  it("goes on after a match the engine breaks off, and counts nothing of it", () => {
    // Every rally breaks off at once, whatever the balancing values are.
    const { batches, brokenOff } = playPairing(VARIED, { ...OPTIONS, balancing: ONE_SHOT });
    expect(brokenOff).toHaveLength(OPTIONS.matches);
    expect(new Set(brokenOff.map(({ seed }) => seed)).size).toBe(OPTIONS.matches);
    expect(brokenOff[0]).toMatchObject({ pairing: VARIED.id });
    expect(brokenOff[0]?.message).toContain("shots");
    expect(batches.every((batch) => batch.points === 0 && batch.matches === 0)).toBe(true);
  });

  it("plays different matches in every pairing and for every seed", () => {
    // Broken-off matches name their seeds.
    const seedsOf = (pairing: Pairing, seed: number): number[] =>
      playPairing(pairing, { ...OPTIONS, seed, balancing: ONE_SHOT }).brokenOff.map(
        (match) => match.seed,
      );
    const next = PAIRINGS[PAIRINGS.indexOf(VARIED) + 1]!;
    const seeds = [...seedsOf(VARIED, 1), ...seedsOf(next, 1), ...seedsOf(VARIED, 2)];
    expect(new Set(seeds).size).toBe(3 * OPTIONS.matches);
  });

  it("does not hide a mistake in the players", () => {
    const { playerA, playerB } = VARIED.createPlayers(() => 0.5);
    const invalid = { ...playerA, mental: { ...playerA.mental, confidence: 0 } };
    const pairing = { ...VARIED, createPlayers: () => ({ playerA: invalid, playerB }) };
    expect(() => playPairing(pairing, OPTIONS)).toThrow("confidence");
  });
});

describe("matchSeed", () => {
  it("gives every match its own seed and stays in the range of the engine", () => {
    const seeds = [0, 1, 2].flatMap((pairing) =>
      [0, 1, 2, 3].map((match) => matchSeed(4294967290, pairing, 4, match)),
    );
    expect(new Set(seeds).size).toBe(12);
    // Whole runs with neighboring seeds must not overlap.
    const run = (seed: number): number[] =>
      Array.from({ length: 68000 }, (_, match) => matchSeed(seed, 0, 68000, match));
    expect(new Set([...run(1), ...run(2), ...run(3)]).size).toBe(3 * 68000);
    expect(seeds.every((seed) => seed >= 0 && seed <= 4294967295)).toBe(true);
  });
});
