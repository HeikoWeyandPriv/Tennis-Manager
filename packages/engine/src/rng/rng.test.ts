import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { RngPurpose, RngStream, RngStreams } from "./rng";
import { createRngStreams, nextFloat, nextInt } from "./rng";

const PURPOSES: readonly RngPurpose[] = ["pointSimulation", "bouncePoint", "matchStart"];

function drawFloats(start: RngStream, count: number): { values: number[]; rngStream: RngStream } {
  const values: number[] = [];
  let rngStream = start;
  for (let i = 0; i < count; i += 1) {
    const draw = nextFloat(rngStream);
    values.push(draw.value);
    rngStream = draw.rngStream;
  }
  return { values, rngStream };
}

/** Narrows parsed JSON to a stream without an `as` cast. */
function isRngStream(value: unknown): value is RngStream {
  return (
    typeof value === "object" &&
    value !== null &&
    "state" in value &&
    typeof value.state === "number"
  );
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

  it("drawing does not mutate the given stream", () => {
    const rngStream = createRngStreams(7).matchStart;
    const before = JSON.stringify(rngStream);
    nextFloat(rngStream);
    expect(JSON.stringify(rngStream)).toBe(before);
  });
});

// Fixed reference values. If this test fails, the generator or the stream
// derivation changed and saved seeds (scripts, mass tests, "play the match
// again") would produce different matches. Only update deliberately.
describe("fixed reference values", () => {
  const expected: ReadonlyArray<{
    seed: number;
    streams: { readonly [P in RngPurpose]: { state: number; first: number[] } };
  }> = [
    {
      seed: 0,
      streams: {
        pointSimulation: {
          state: 33350994,
          first: [0.847061958629638, 0.4523068983107805, 0.05190921272151172],
        },
        bouncePoint: {
          state: 83415710,
          first: [0.23138010664843023, 0.9312965031713247, 0.9923502982128412],
        },
        matchStart: {
          state: 260840893,
          first: [0.9657777666579932, 0.255327983526513, 0.3232854416128248],
        },
      },
    },
    {
      seed: 42,
      streams: {
        pointSimulation: {
          state: 3997597525,
          first: [0.4320438194554299, 0.14775580167770386, 0.9301510429941118],
        },
        bouncePoint: {
          state: 2815009970,
          first: [0.9230492981150746, 0.5787812925409526, 0.514078983804211],
        },
        matchStart: {
          state: 3977819666,
          first: [0.540058173937723, 0.5120317256078124, 0.2895845582243055],
        },
      },
    },
    {
      seed: 2 ** 32 - 1,
      streams: {
        pointSimulation: {
          state: 2767685996,
          first: [0.8620132235810161, 0.5648478411603719, 0.6960394671186805],
        },
        bouncePoint: {
          state: 538578972,
          first: [0.07660919358022511, 0.14899326930753887, 0.3866712939925492],
        },
        matchStart: {
          state: 1885302839,
          first: [0.5867948299273849, 0.8332373502198607, 0.5747064326424152],
        },
      },
    },
  ];

  it.each(expected)("seed $seed gives the documented streams", ({ seed, streams }) => {
    const actual: RngStreams = createRngStreams(seed);
    for (const purpose of PURPOSES) {
      expect(actual[purpose].state).toBe(streams[purpose].state);
      expect(drawFloats(actual[purpose], 3).values).toEqual(streams[purpose].first);
    }
  });
});

describe("streams", () => {
  it("purposes start with different states", () => {
    const streams = createRngStreams(123);
    const states = PURPOSES.map((purpose) => streams[purpose].state);
    expect(new Set(states).size).toBe(PURPOSES.length);
  });

  it("streams do not replay each other within their first draws", () => {
    // A faulty derivation (e.g. one stream starting a few draws after another)
    // would let one stream's states show up in another stream.
    for (const seed of [0, 1, 2, 99, 123, 2 ** 31, 2 ** 32 - 1]) {
      const streams = createRngStreams(seed);
      const statesPerPurpose = PURPOSES.map((purpose) => {
        const states = new Set<number>([streams[purpose].state]);
        let rngStream = streams[purpose];
        for (let i = 0; i < 1000; i += 1) {
          rngStream = nextFloat(rngStream).rngStream;
          states.add(rngStream.state);
        }
        return states;
      });
      const all = new Set(statesPerPurpose.flatMap((states) => [...states]));
      const total = statesPerPurpose.reduce((sum, states) => sum + states.size, 0);
      expect(all.size).toBe(total);
    }
  });
});

describe("serialization", () => {
  it("a restored stream continues with the same sequence", () => {
    const start = createRngStreams(2024).pointSimulation;
    const { rngStream } = drawFloats(start, 17);
    const restored: unknown = JSON.parse(JSON.stringify(rngStream));
    if (!isRngStream(restored)) {
      throw new Error("restored value is not a stream");
    }
    expect(restored).toEqual(rngStream);
    expect(drawFloats(restored, 10).values).toEqual(drawFloats(rngStream, 10).values);
  });

  it("the whole stream set survives JSON", () => {
    const streams = createRngStreams(5);
    expect(JSON.parse(JSON.stringify(streams))).toEqual(streams);
  });
});

describe("nextFloat", () => {
  it("stays in [0, 1) and is roughly uniform", () => {
    const buckets = new Array<number>(10).fill(0);
    let rngStream = createRngStreams(31337).pointSimulation;
    const count = 20000;
    for (let i = 0; i < count; i += 1) {
      const draw = nextFloat(rngStream);
      rngStream = draw.rngStream;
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
    let rngStream = createRngStreams(8).bouncePoint;
    for (let i = 0; i < 500; i += 1) {
      const draw = nextInt(rngStream, -2, 3);
      rngStream = draw.rngStream;
      expect(Number.isInteger(draw.value)).toBe(true);
      seen.add(draw.value);
    }
    expect([...seen].sort((x, y) => x - y)).toEqual([-2, -1, 0, 1, 2, 3]);
  });

  it("is roughly uniform", () => {
    const counts = new Map<number, number>();
    let rngStream = createRngStreams(2718).bouncePoint;
    const count = 60000;
    for (let i = 0; i < count; i += 1) {
      const draw = nextInt(rngStream, 1, 6);
      rngStream = draw.rngStream;
      counts.set(draw.value, (counts.get(draw.value) ?? 0) + 1);
    }
    expect([...counts.keys()].sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const value of counts.values()) {
      expect(value / count).toBeGreaterThan(0.15);
      expect(value / count).toBeLessThan(0.185);
    }
  });

  it("returns the only value for min equal to max", () => {
    expect(nextInt(createRngStreams(1).matchStart, 4, 4).value).toBe(4);
  });

  it("accepts a range of exactly 2^32 values", () => {
    const { value } = nextInt(createRngStreams(1).matchStart, 0, 2 ** 32 - 1);
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThanOrEqual(2 ** 32 - 1);
  });

  it.each([
    [3, 2],
    [0.5, 2],
    [0, 2.5],
    [0, Number.NaN],
    [0, Number.POSITIVE_INFINITY],
    [Number.NEGATIVE_INFINITY, 0],
    [0, 2 ** 53],
    [0, 2 ** 32],
  ])("rejects range [%s, %s]", (min, max) => {
    expect(() => nextInt(createRngStreams(1).matchStart, min, max)).toThrow(Error);
  });
});

// Property tests with fast-check (ADR 0008). A fixed fast-check seed and a bounded
// number of runs keep them fast and reproducible in CI; a failure prints the
// counterexample, which can be replayed with this seed. The seed value is arbitrary.
const PROPERTY_TEST_PARAMETERS = { seed: 42, numRuns: 200 } as const;
// ADR 0016: a seed is an unsigned 32-bit integer.
const seedArbitrary = fc.integer({ min: 0, max: 2 ** 32 - 1 });
// Enough draws to move away from the start state; the seed hash spreads the rest.
const MAX_DRAWS = 200;
const drawCountArbitrary = fc.integer({ min: 0, max: MAX_DRAWS });
// rng.ts: nextInt supports ranges of at most 2^32 values within the safe integers.
const MAX_RANGE_WIDTH = 2 ** 32 - 1;
const rangeArbitrary = fc
  .oneof(
    // Small ranges around zero, including negative bounds.
    fc.tuple(fc.integer({ min: -1000, max: 1000 }), fc.integer({ min: 0, max: 100 })),
    // min equal to max.
    fc.tuple(fc.integer({ min: -1000, max: 1000 }), fc.constant(0)),
    // Large ranges up to 2^32 values anywhere within the safe integers.
    fc.tuple(
      fc.integer({ min: -Number.MAX_SAFE_INTEGER, max: Number.MAX_SAFE_INTEGER }),
      fc.integer({ min: 0, max: MAX_RANGE_WIDTH }),
    ),
  )
  .map(([anchor, width]) => {
    const min = Math.min(anchor, Number.MAX_SAFE_INTEGER - width);
    return { min, max: min + width };
  });

describe("properties", () => {
  it("nextFloat stays in [0, 1) for any seed, stream and number of draws", () => {
    fc.assert(
      fc.property(
        seedArbitrary,
        fc.constantFrom(...PURPOSES),
        drawCountArbitrary,
        (seed, purpose, count) => {
          const { value } = nextFloat(drawFloats(createRngStreams(seed)[purpose], count).rngStream);
          return value >= 0 && value < 1;
        },
      ),
      PROPERTY_TEST_PARAMETERS,
    );
  });

  it("nextInt stays in [min, max] for any valid range", () => {
    fc.assert(
      fc.property(seedArbitrary, drawCountArbitrary, rangeArbitrary, (seed, count, range) => {
        const start = drawFloats(createRngStreams(seed).bouncePoint, count).rngStream;
        const { value } = nextInt(start, range.min, range.max);
        return Number.isInteger(value) && value >= range.min && value <= range.max;
      }),
      PROPERTY_TEST_PARAMETERS,
    );
  });

  it("all streams restored from JSON continue with the identical sequences", () => {
    fc.assert(
      fc.property(seedArbitrary, drawCountArbitrary, (seed, count) => {
        const streams = createRngStreams(seed);
        return PURPOSES.every((purpose) => {
          const { rngStream } = drawFloats(streams[purpose], count);
          const restored: unknown = JSON.parse(JSON.stringify(rngStream));
          return (
            isRngStream(restored) &&
            JSON.stringify(drawFloats(restored, 10)) === JSON.stringify(drawFloats(rngStream, 10))
          );
        });
      }),
      PROPERTY_TEST_PARAMETERS,
    );
  });
});
