import { describe, expect, it } from "vitest";
import { isValidSeed } from "./log-common.ts";

describe("isValidSeed", () => {
  it.each([
    [0, true],
    [4294967295, true],
    [-1, false],
    [4294967296, false],
    [1.5, false],
    [NaN, false],
  ])("of %d is %s", (seed, expected) => {
    expect(isValidSeed(seed)).toBe(expected);
  });
});
