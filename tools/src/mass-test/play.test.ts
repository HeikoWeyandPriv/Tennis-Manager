import { describe, expect, it } from "vitest";
import { BALANCING } from "@tennis-manager/config";
import { PAIRINGS } from "./pairings.ts";
import { matchSeed, playPairing } from "./play.ts";

const VARIED = PAIRINGS.find(({ id }) => id === "ranks.varied.201-300.301-500")!;
const OPTIONS = { seed: 5, matches: 30, balancing: BALANCING };

describe("playPairing", () => {
  it("spreads all matches over 20 batches", () => {
    const { batches, brokenOff } = playPairing(VARIED, OPTIONS);
    expect(batches).toHaveLength(20);
    expect(batches.reduce((sum, { matches }) => sum + matches, 0)).toBe(30);
    expect(brokenOff).toEqual([]);
  });

  it("repeats its results for the same seed only", () => {
    const first = playPairing(VARIED, OPTIONS);
    expect(playPairing(VARIED, OPTIONS).batches).toEqual(first.batches);
    expect(playPairing(VARIED, { ...OPTIONS, seed: 6 }).batches).not.toEqual(first.batches);
  });

  it("goes on after a match the engine breaks off, and names its seed", () => {
    // With so few shots allowed, some matches contain a longer point and others do not.
    const options = {
      seed: 5,
      matches: 100,
      balancing: { ...BALANCING, maxShotsPerPoint: 22 },
    };
    const { batches, brokenOff } = playPairing(VARIED, options);
    const played = batches.reduce((sum, { matches }) => sum + matches, 0);
    expect(played).toBeGreaterThan(0);
    expect(brokenOff.length).toBeGreaterThan(0);
    expect(played + brokenOff.length).toBe(100);
    const seeds = brokenOff.map(({ seed }) => seed);
    expect(new Set(seeds).size).toBe(seeds.length);
    for (const { pairing, message } of brokenOff) {
      expect(pairing).toBe(VARIED.id);
      expect(message).toContain("22");
    }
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
    expect(seeds.every((seed) => seed >= 0 && seed <= 4294967295)).toBe(true);
  });
});
