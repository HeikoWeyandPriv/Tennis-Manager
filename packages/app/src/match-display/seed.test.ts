import { describe, expect, it } from "vitest";
import { parseSeed, randomSeed } from "./seed";

describe("randomSeed", () => {
  it("is a different whole number of 32 bits each time", () => {
    const seeds = Array.from({ length: 20 }, randomSeed);
    expect(new Set(seeds).size).toBeGreaterThan(1);
    for (const seed of seeds) {
      expect(parseSeed(String(seed))).toBe(seed);
    }
  });
});

describe("parseSeed", () => {
  it.each([
    ["0", 0],
    [" 279 ", 279],
    ["4294967295", 4294967295],
  ])("reads %j", (text, seed) => {
    expect(parseSeed(text)).toBe(seed);
  });

  it.each(["", " ", "-1", "1.5", "1e3", "abc", "4294967296"])("rejects %j", (text) => {
    expect(parseSeed(text)).toBeNull();
  });
});
