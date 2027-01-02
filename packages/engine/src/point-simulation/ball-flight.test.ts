import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { flightTime, optimalHitPoint, type FlightKind } from "./ball-flight";

// Own test values, independent of `config/` (ADR 0008).
const BALANCING = {
  flightProfile: {
    rally: { power: 35, topspin: 30, slice: 20, dropShot: 10, lob: 25, volley: 15, smash: 40 },
    serve: 65,
  },
  ballSpeed: {
    rally: {
      power: { atLowest: 30, atHighest: 38 },
      topspin: { atLowest: 22, atHighest: 30 },
      slice: { atLowest: 18, atHighest: 24 },
      dropShot: { atLowest: 10, atHighest: 12 },
      lob: { atLowest: 12, atHighest: 16 },
      volley: { atLowest: 20, atHighest: 28 },
      smash: { atLowest: 32, atHighest: 42 },
    },
    serve: {
      power: { atLowest: 45, atHighest: 55 },
      kick: { atLowest: 35, atHighest: 42 },
      slice: { atLowest: 38, atHighest: 46 },
    },
    riskWeight: 0.5,
    skillWeight: 0.5,
    serveFlightTimeFactor: 0.8,
    speedShare: {
      belowArrivalQuality: 75,
      atArrivalQuality0: {
        power: 1,
        topspin: 1,
        slice: 1,
        dropShot: 1,
        lob: 1,
        volley: 1,
        smash: 1,
      },
    },
  },
};

describe("optimalHitPoint", () => {
  it.each<[FlightKind, number]>([
    ["power", 125],
    ["topspin", 120],
    ["slice", 110],
    ["dropShot", 100],
    ["lob", 115],
    ["volley", 105],
    ["smash", 130],
    ["serve", 155],
  ])("%s straight ahead continues to y = %i", (kind, y) => {
    expect(optimalHitPoint({ x: 0, y: -110 }, { x: 0, y: 90 }, kind, BALANCING)).toEqual({
      x: 0,
      y,
    });
    expect(optimalHitPoint({ x: 0, y: 110 }, { x: 0, y: -90 }, kind, BALANCING)).toEqual({
      x: 0,
      y: -y,
    });
  });

  it("keeps the direction of a diagonal ball", () => {
    // Direction (90, 120) / 150: 30 dm more are 18 to the side and 24 forward.
    expect(optimalHitPoint({ x: -60, y: -30 }, { x: 30, y: 90 }, "topspin", BALANCING)).toEqual({
      x: 48,
      y: 114,
    });
  });

  it("rounds to whole decimeters", () => {
    // Direction (10, 200) / 200.25: 30 dm more are 1.498 to the side and 29.96 forward.
    expect(optimalHitPoint({ x: 0, y: -110 }, { x: 10, y: 90 }, "topspin", BALANCING)).toEqual({
      x: 11,
      y: 120,
    });
  });

  it("stays within the run-off", () => {
    expect(optimalHitPoint({ x: 0, y: -10 }, { x: 0, y: 150 }, "serve", BALANCING)).toEqual({
      x: 0,
      y: 183,
    });
  });
});

describe("optimalHitPoint for random balls", () => {
  it("is in whole decimeters within the run-off, mirrored on the other half", async () => {
    const x = fc.integer({ min: -78, max: 78 });
    await fc.assert(
      fc.property(
        fc.record({ x, y: fc.integer({ min: -183, max: -1 }) }),
        fc.record({ x, y: fc.integer({ min: 1, max: 183 }) }),
        fc.constantFrom<FlightKind>(
          "power",
          "topspin",
          "slice",
          "dropShot",
          "lob",
          "volley",
          "smash",
          "serve",
        ),
        (start, bouncePoint, kind) => {
          const turn = (point: { x: number; y: number }) => ({ x: -point.x + 0, y: -point.y });
          const hitPoint = optimalHitPoint(start, bouncePoint, kind, BALANCING);
          expect(Number.isInteger(hitPoint.x) && Number.isInteger(hitPoint.y)).toBe(true);
          expect(Math.abs(hitPoint.x)).toBeLessThanOrEqual(78);
          expect(Math.abs(hitPoint.y)).toBeLessThanOrEqual(183);
          expect(optimalHitPoint(turn(start), turn(bouncePoint), kind, BALANCING)).toEqual(
            turn(hitPoint),
          );
        },
      ),
    );
  });
});

describe("flightTime", () => {
  // 150 dm = 15 m
  const START = { x: -60, y: -30 };
  const END = { x: 30, y: 90 };

  it("is distance divided by speed in the rally", () => {
    expect(flightTime(START, END, 30, "power", BALANCING)).toBeCloseTo(0.5, 10);
    expect(flightTime(START, END, 15, "lob", BALANCING)).toBeCloseTo(1, 10);
  });

  it("is longer for a serve, because its speed is the initial speed", () => {
    expect(flightTime(START, END, 30, "serve", BALANCING)).toBeCloseTo(0.5 / 0.8, 10);
  });
});
