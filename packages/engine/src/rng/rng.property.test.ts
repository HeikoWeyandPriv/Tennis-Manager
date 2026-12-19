import * as fc from "fast-check";
import { describe, it } from "vitest";
import { PROPERTY_TEST_PARAMETERS } from "../property-test-config";
import type { RngPurpose, RngStream } from "./rng";
import { createRngStreams, nextFloat, nextInt } from "./rng";

const seedArbitrary = fc.integer({ min: 0, max: 2 ** 32 - 1 });
const purposeArbitrary = fc.constantFrom<RngPurpose>(
  "pointSimulation",
  "bouncePoint",
  "matchStart",
);
const drawCountArbitrary = fc.integer({ min: 0, max: 200 });

/** Advances a stream by the given number of float draws. */
function advance(start: RngStream, count: number): RngStream {
  let rngStream = start;
  for (let i = 0; i < count; i += 1) {
    rngStream = nextFloat(rngStream).rngStream;
  }
  return rngStream;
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

describe("rng properties", () => {
  it("nextFloat stays in [0, 1) for any seed and number of draws", () => {
    fc.assert(
      fc.property(seedArbitrary, purposeArbitrary, drawCountArbitrary, (seed, purpose, count) => {
        const { value } = nextFloat(advance(createRngStreams(seed)[purpose], count));
        return value >= 0 && value < 1;
      }),
      PROPERTY_TEST_PARAMETERS,
    );
  });

  it("nextInt stays in [min, max] for any valid range", () => {
    const rangeArbitrary = fc
      .tuple(fc.integer({ min: -1_000_000, max: 1_000_000 }), fc.nat(1_000_000))
      .map(([min, width]) => ({ min, max: min + width }));
    fc.assert(
      fc.property(
        seedArbitrary,
        drawCountArbitrary,
        rangeArbitrary,
        (seed, count, { min, max }) => {
          const start = advance(createRngStreams(seed).bouncePoint, count);
          const { value } = nextInt(start, min, max);
          return Number.isInteger(value) && value >= min && value <= max;
        },
      ),
      PROPERTY_TEST_PARAMETERS,
    );
  });

  it("a stream restored from JSON continues with the identical sequence", () => {
    fc.assert(
      fc.property(seedArbitrary, drawCountArbitrary, (seed, count) => {
        const rngStream = advance(createRngStreams(seed).pointSimulation, count);
        const restored: unknown = JSON.parse(JSON.stringify(rngStream));
        if (!isRngStream(restored)) {
          return false;
        }
        let original = rngStream;
        let copy = restored;
        for (let i = 0; i < 10; i += 1) {
          const a = nextFloat(original);
          const b = nextFloat(copy);
          if (a.value !== b.value || a.rngStream.state !== b.rngStream.state) {
            return false;
          }
          original = a.rngStream;
          copy = b.rngStream;
        }
        return true;
      }),
      PROPERTY_TEST_PARAMETERS,
    );
  });
});
