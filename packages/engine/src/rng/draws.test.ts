import { describe, expect, it } from "vitest";
import { nextNormalPair, pickWeighted, type WeightedOption } from "./draws";
import { createRngStreams, nextFloat, type RngStream } from "./rng";

const DRAWS = 20000;
const START = createRngStreams(4711).pointSimulation;

function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

describe("pickWeighted", () => {
  const OPTIONS: readonly WeightedOption<string>[] = [
    ["never", 0],
    ["rare", 1],
    ["often", 3],
    ["alsoNever", 0],
  ];

  it("picks each option as often as its weight says, and never one without weight", () => {
    const counts = new Map<string, number>();
    let rngStream: RngStream = START;
    for (let i = 0; i < DRAWS; i++) {
      const pick = pickWeighted(rngStream, OPTIONS);
      counts.set(pick.option, (counts.get(pick.option) ?? 0) + 1);
      rngStream = pick.rngStream;
    }
    expect([...counts.keys()].sort()).toEqual(["often", "rare"]);
    expect((counts.get("rare") ?? 0) / DRAWS).toBeCloseTo(0.25, 1.7);
  });

  it("maps the draw to the options in their order", () => {
    // 0.25 of the total weight belongs to the first of these options.
    const options: readonly WeightedOption<string>[] = [
      ["first", 1],
      ["second", 3],
    ];
    let rngStream: RngStream = START;
    for (let i = 0; i < 100; i++) {
      const draw = nextFloat(rngStream);
      const pick = pickWeighted(rngStream, options);
      expect(pick.option).toBe(draw.value < 0.25 ? "first" : "second");
      // Exactly one draw, whatever the result.
      expect(pick.rngStream).toEqual(draw.rngStream);
      rngStream = pick.rngStream;
    }
  });

  it("throws if no option has a weight", () => {
    expect(() => pickWeighted(START, [["only", 0]])).toThrow(
      "Cannot pick an option: expected at least one weight above 0.",
    );
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -2])("throws for the weight %s", (weight) => {
    const options: readonly WeightedOption<string>[] = [
      ["good", 3],
      ["bad", weight],
    ];
    expect(() => pickWeighted(START, options)).toThrow(
      `Invalid weight ${String(weight)} of bad: expected a finite number >= 0.`,
    );
  });
});

describe("nextNormalPair", () => {
  it("draws independent values with mean 0 and standard deviation 1", () => {
    const first: number[] = [];
    const second: number[] = [];
    let rngStream: RngStream = START;
    for (let i = 0; i < DRAWS; i++) {
      const draw = nextNormalPair(rngStream);
      first.push(draw.values[0]);
      second.push(draw.values[1]);
      rngStream = draw.rngStream;
    }
    for (const values of [first, second]) {
      expect(Math.abs(mean(values))).toBeLessThan(0.03);
      expect(Math.sqrt(mean(values.map((value) => value * value)))).toBeCloseTo(1, 1.5);
      // Share within one and two standard deviations of a normal distribution.
      expect(mean(values.map((value) => (Math.abs(value) < 1 ? 1 : 0)))).toBeCloseTo(0.683, 1.7);
      expect(mean(values.map((value) => (Math.abs(value) < 2 ? 1 : 0)))).toBeCloseTo(0.954, 2);
    }
    const products = first.map((value, i) => value * (second[i] ?? 0));
    expect(Math.abs(mean(products))).toBeLessThan(0.03);
  });

  it("copes with a draw of exactly 0", () => {
    const rngStream: RngStream = { state: 2463401483 };
    expect(nextFloat(rngStream).value).toBe(0);
    // The logarithm of 1 is 0, so both values are 0 and not infinite.
    const { values } = nextNormalPair(rngStream);
    expect(Math.abs(values[0])).toBe(0);
    expect(Math.abs(values[1])).toBe(0);
  });

  it("gives the same values for the same stream and advances it by two draws", () => {
    const draw = nextNormalPair(START);
    expect(nextNormalPair(START)).toEqual(draw);
    expect(draw.rngStream).toEqual(nextFloat(nextFloat(START).rngStream).rngStream);
  });
});
