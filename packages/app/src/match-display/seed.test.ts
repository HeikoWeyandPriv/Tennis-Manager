import { parseSeed } from "@tennis-manager/match-text";
import { describe, expect, it } from "vitest";
import { randomSeed } from "./seed";

describe("randomSeed", () => {
  it("is a different valid seed each time", () => {
    const seeds = Array.from({ length: 20 }, randomSeed);
    expect(new Set(seeds).size).toBeGreaterThan(1);
    for (const seed of seeds) {
      expect(parseSeed(String(seed))).toBe(seed);
    }
  });
});
