import { describe, expect, it } from "vitest";
import type { RngState } from "./rng";
import { createRngStreams, nextFloat, nextInt, RNG_PURPOSES } from "./rng";

function drawFloats(start: RngState, count: number): { values: number[]; rng: RngState } {
  const values: number[] = [];
  let rng = start;
  for (let i = 0; i < count; i += 1) {
    const draw = nextFloat(rng);
    values.push(draw.value);
    rng = draw.rng;
  }
  return { values, rng };
}

describe("seed validation", () => {
  it.each([-1, 1.5, 2 ** 32, Number.NaN, Number.POSITIVE_INFINITY])("rejects %s", (seed) => {
    expect(() => createRngStreams(seed)).toThrow(Error);
  });

  it.each([0, 1, 2 ** 32 - 1])("accepts %s", (seed) => {
    expect(() => createRngStreams(seed)).not.toThrow();
  });
});

describe("determinism", () => {
  it("same seed gives the same sequence", () => {
    const a = drawFloats(createRngStreams(42).pointSimulation, 50).values;
    const b = drawFloats(createRngStreams(42).pointSimulation, 50).values;
    expect(a).toEqual(b);
  });

  it("different seeds give different sequences", () => {
    const a = drawFloats(createRngStreams(1).pointSimulation, 20).values;
    const b = drawFloats(createRngStreams(2).pointSimulation, 20).values;
    expect(a).not.toEqual(b);
  });

  it("drawing does not mutate the given state", () => {
    const rng = createRngStreams(7).matchStart;
    const before = JSON.stringify(rng);
    nextFloat(rng);
    expect(JSON.stringify(rng)).toBe(before);
  });
});

describe("streams", () => {
  it("purposes start with different states", () => {
    const streams = createRngStreams(123);
    const states = RNG_PURPOSES.map((purpose) => streams[purpose].state);
    expect(new Set(states).size).toBe(RNG_PURPOSES.length);
  });

  it("extra draws in one stream do not change another", () => {
    const first = createRngStreams(99);
    const second = createRngStreams(99);
    drawFloats(first.pointSimulation, 1000);
    expect(drawFloats(first.bouncePoint, 10).values).toEqual(
      drawFloats(second.bouncePoint, 10).values,
    );
    expect(first.matchStart).toEqual(second.matchStart);
  });
});

describe("serialization", () => {
  it("a restored stream continues with the same sequence", () => {
    const start = createRngStreams(2024).pointSimulation;
    const { rng } = drawFloats(start, 17);
    const restored: unknown = JSON.parse(JSON.stringify(rng));
    expect(restored).toEqual(rng);
    const expected = drawFloats(rng, 10).values;
    const actual = drawFloats(restored as RngState, 10).values;
    expect(actual).toEqual(expected);
  });

  it("the whole stream set survives JSON", () => {
    const streams = createRngStreams(5);
    expect(JSON.parse(JSON.stringify(streams))).toEqual(streams);
  });
});

describe("nextFloat", () => {
  it("stays in [0, 1) and is roughly uniform", () => {
    const buckets = new Array<number>(10).fill(0);
    let rng = createRngStreams(31337).pointSimulation;
    const count = 20000;
    for (let i = 0; i < count; i += 1) {
      const draw = nextFloat(rng);
      rng = draw.rng;
      expect(draw.value).toBeGreaterThanOrEqual(0);
      expect(draw.value).toBeLessThan(1);
      const index = Math.floor(draw.value * 10);
      buckets[index] = (buckets[index] ?? 0) + 1;
    }
    for (const bucket of buckets) {
      expect(bucket / count).toBeGreaterThan(0.08);
      expect(bucket / count).toBeLessThan(0.12);
    }
  });
});

describe("nextInt", () => {
  it("covers the inclusive range and stays inside it", () => {
    const seen = new Set<number>();
    let rng = createRngStreams(8).bouncePoint;
    for (let i = 0; i < 500; i += 1) {
      const draw = nextInt(rng, -2, 3);
      rng = draw.rng;
      expect(Number.isInteger(draw.value)).toBe(true);
      seen.add(draw.value);
    }
    expect([...seen].sort((x, y) => x - y)).toEqual([-2, -1, 0, 1, 2, 3]);
  });

  it("returns the only value for min equal to max", () => {
    expect(nextInt(createRngStreams(1).matchStart, 4, 4).value).toBe(4);
  });

  it.each([
    [3, 2],
    [0.5, 2],
    [0, Number.NaN],
  ])("rejects range [%s, %s]", (min, max) => {
    expect(() => nextInt(createRngStreams(1).matchStart, min, max)).toThrow(Error);
  });
});
