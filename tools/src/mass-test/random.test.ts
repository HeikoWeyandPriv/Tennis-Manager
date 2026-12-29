import { describe, expect, it } from "vitest";
import { randomSource } from "./random.ts";

const draws = (seed: number, count: number): number[] => {
  const random = randomSource(seed);
  return Array.from({ length: count }, () => random());
};

describe("randomSource", () => {
  it("repeats its draws for the same seed only", () => {
    expect(draws(7, 5)).toEqual(draws(7, 5));
    expect(draws(7, 5)).not.toEqual(draws(8, 5));
  });

  it("spreads its draws evenly from 0 to 1", () => {
    const values = draws(1, 20000);
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    for (let tenth = 0; tenth < 10; tenth += 1) {
      const share = values.filter((value) => Math.floor(value * 10) === tenth).length / 20000;
      expect(share).toBeGreaterThan(0.09);
      expect(share).toBeLessThan(0.11);
    }
  });

  it("gives unrelated first draws for neighboring seeds", () => {
    const first = Array.from({ length: 5000 }, (_, seed) => draws(seed, 1)[0] ?? 0);
    const mean = first.reduce((sum, value) => sum + value, 0) / first.length;
    expect(mean).toBeGreaterThan(0.48);
    expect(mean).toBeLessThan(0.52);
  });
});
