import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Handedness, Player } from "../player/player";
import { createTestPlayer } from "../player/test-player";
import {
  arrivalBand,
  optimalDistance,
  resolveArrival,
  shotSide,
  type ArrivalSituation,
} from "./arrival";

// Own test values, independent of `config/` (ADR 0008).
const BALANCING = {
  arrival: {
    optimalDistancePerHeight: { forehand: 0.5, oneHandedBackhand: 0.4, twoHandedBackhand: 0.3 },
    fullQualityTimeReserve: 0.4,
    justInTimeQuality: 40,
    missedDeviationCm: 30,
    bands: { comfortable: 75, underPressure: 50 },
  },
  movement: {
    runningSpeed: { atLowest: 2, atHighest: 4 },
    reactionTime: { atLowest: 0.4, atHighest: 0.2 },
    followThrough: { rally: 0.5, serve: 0.8 },
  },
  tallPlayer: { fromHeightCm: 190, runningSpeedLossPerCm: 0.004, serveSkillBonusPerCm: 0.5 },
};

/** Reacts in 0.2 s, runs 40 dm per second, stands 9 dm from a forehand at 180 cm. */
function fastPlayer(innate: Partial<Player["innate"]> = {}): Player {
  return createTestPlayer({
    physical: { quickness: 100 },
    innate: { gameIntelligence: 100, ...innate },
  });
}

describe("shotSide", () => {
  it.each([
    ["right", "lower", 20, "forehand"],
    ["right", "lower", 5, "backhand"],
    ["left", "lower", 20, "backhand"],
    ["left", "lower", 5, "forehand"],
    // From the upper half the player looks down: his right is on the left of the picture.
    ["right", "upper", 20, "backhand"],
    ["right", "upper", 5, "forehand"],
    ["left", "upper", 20, "forehand"],
    ["left", "upper", 5, "backhand"],
    // Exactly level with the player at x = 10.
    ["right", "lower", 10, "forehand"],
    ["left", "lower", 10, "forehand"],
    ["right", "upper", 10, "forehand"],
    ["left", "upper", 10, "forehand"],
  ] as const)("%s-handed on the %s half, ball at x = %i: %s", (handedness, half, x, expected) => {
    const y = half === "lower" ? -119 : 119;
    expect(shotSide({ x: 10, y }, { x, y }, half, handedness)).toBe(expected);
  });
});

describe("optimalDistance", () => {
  it.each([
    ["forehand", "oneHanded", 180, 9],
    ["forehand", "twoHanded", 180, 9],
    ["backhand", "oneHanded", 180, 7.2],
    ["backhand", "twoHanded", 180, 5.4],
    ["forehand", "twoHanded", 215, 10.75],
  ] as const)("%s, %s, %i cm: %s dm", (side, backhandType, height, expected) => {
    expect(optimalDistance(fastPlayer({ backhandType, height }), side, BALANCING)).toBeCloseTo(
      expected,
      10,
    );
  });
});

describe("arrivalBand", () => {
  it.each([
    [100, "comfortable"],
    [75, "comfortable"],
    [74.9, "underPressure"],
    [50, "underPressure"],
    [49.9, "barely"],
    [0.1, "barely"],
    [0, "missed"],
  ] as const)("of quality %s is %s", (quality, expected) => {
    expect(arrivalBand(quality, BALANCING)).toBe(expected);
  });
});

describe("resolveArrival", () => {
  // Forehand target position is (12, -119): 12 dm to run, which takes 0.3 s after 0.2 s
  // of reaction. The player is just in time after 0.5 s.
  const SITUATION: ArrivalSituation = {
    player: fastPlayer(),
    courtHalf: "lower",
    position: { x: 0, y: -119 },
    optimalHitPoint: { x: 21, y: -119 },
    flightTime: 0.7,
  };

  it("returns all intermediate values of a calculated example", () => {
    const arrival = resolveArrival(SITUATION, BALANCING);
    expect(arrival.shotSide).toBe("forehand");
    expect(arrival.endPosition).toEqual({ x: 12, y: -119 });
    expect(arrival.reactionTime).toBeCloseTo(0.2, 10);
    expect(arrival.runningSpeed).toBeCloseTo(4, 10);
    expect(arrival.distanceCovered).toBeCloseTo(12, 10);
    expect(arrival.optimalDistance).toBeCloseTo(9, 10);
    expect(arrival.timeReserve).toBeCloseTo(0.2, 10);
    expect(arrival.remainingDeviation).toBe(0);
    expect(arrival.arrivalQuality).toBeCloseTo(70, 10);
  });

  it.each([
    // Time reserve: 100 from 0.4 s, 40 just in time.
    [2, 100],
    [0.9, 100],
    [0.89, 98.5],
    [0.6, 55],
    [0.5, 40],
    // Late: each 0.025 s is 1 dm short, missed from 3 dm.
    [0.4925, 36],
    [0.475, 26.666667],
    [0.45, 13.333333],
    [0.4251, 0.053333],
    [0.425, 0],
    [0.3, 0],
    // The ball arrives before the player has reacted.
    [0.1, 0],
  ])("a flight time of %s s gives quality %s", (flightTime, expected) => {
    expect(resolveArrival({ ...SITUATION, flightTime }, BALANCING).arrivalQuality).toBeCloseTo(
      expected,
      5,
    );
  });

  it("runs diagonally on the straight way", () => {
    // Target position (24, -87): 24 dm sideways and 32 dm forward are 40 dm, 1 s.
    const diagonal = { ...SITUATION, optimalHitPoint: { x: 33, y: -87 } };
    const inTime = resolveArrival({ ...diagonal, flightTime: 1.4 }, BALANCING);
    expect(inTime.distanceCovered).toBeCloseTo(40, 10);
    expect(inTime.arrivalQuality).toBeCloseTo(70, 10);
    expect(inTime.endPosition).toEqual({ x: 24, y: -87 });

    // 38 of 40 dm: (22.8, -88.6), rounded.
    const late = resolveArrival({ ...diagonal, flightTime: 1.15 }, BALANCING);
    expect(late.remainingDeviation).toBeCloseTo(2, 10);
    expect(late.endPosition).toEqual({ x: 23, y: -89 });
  });

  it("uses all attributes of the player", () => {
    // Quickness 34 is a third, game intelligence 67 two thirds of the scale. 205 cm cost
    // 6 % of the speed. The one-handed backhand is hit from 8.2 dm: target (-11.8, -110).
    const player = createTestPlayer({
      physical: { quickness: 34 },
      innate: { gameIntelligence: 67, height: 205, backhandType: "oneHanded" },
    });
    const arrival = resolveArrival(
      {
        player,
        courtHalf: "lower",
        position: { x: 10, y: -130 },
        optimalHitPoint: { x: -20, y: -110 },
        flightTime: 1.6,
      },
      BALANCING,
    );
    expect(arrival.shotSide).toBe("backhand");
    expect(arrival.reactionTime).toBeCloseTo(0.266667, 5);
    expect(arrival.runningSpeed).toBeCloseTo(2.506667, 5);
    expect(arrival.optimalDistance).toBeCloseTo(8.2, 10);
    expect(arrival.distanceCovered).toBeCloseTo(29.584455, 5);
    expect(arrival.timeReserve).toBeCloseTo(0.153102, 5);
    expect(arrival.arrivalQuality).toBeCloseTo(62.96536, 4);
    expect(arrival.endPosition).toEqual({ x: -12, y: -110 });
  });

  it("stops a late player on his way and has no time reserve", () => {
    const arrival = resolveArrival({ ...SITUATION, flightTime: 0.45 }, BALANCING);
    expect(arrival.distanceCovered).toBeCloseTo(10, 10);
    expect(arrival.remainingDeviation).toBeCloseTo(2, 10);
    expect(arrival.timeReserve).toBe(0);
    expect(arrival.endPosition).toEqual({ x: 10, y: -119 });
  });

  it("measures the deviation as the missing way, not as a wrong distance to the ball", () => {
    // Right place sideways, but 4 of 12 dm missing in depth (issue #164).
    const arrival = resolveArrival(
      { ...SITUATION, optimalHitPoint: { x: 9, y: -107 }, flightTime: 0.4 },
      BALANCING,
    );
    expect(arrival.remainingDeviation).toBeCloseTo(4, 10);
    expect(arrival.arrivalQuality).toBe(0);
    expect(arrival.endPosition).toEqual({ x: 0, y: -111 });
  });

  it("needs the reaction time even in the right place", () => {
    const inPlace = { ...SITUATION, optimalHitPoint: { x: 9, y: -119 } };
    const arrival = resolveArrival({ ...inPlace, flightTime: 0.4 }, BALANCING);
    expect(arrival.distanceCovered).toBe(0);
    expect(arrival.endPosition).toEqual(SITUATION.position);
    expect(arrival.timeReserve).toBeCloseTo(0.2, 10);
    expect(resolveArrival({ ...inPlace, flightTime: 0.1 }, BALANCING).arrivalQuality).toBeCloseTo(
      40,
      10,
    );
  });

  it.each([
    // The ball lies on the side the player hits on, so he stands on the other side of it.
    ["right", 30, 21],
    ["right", -30, -24.6],
    ["left", 30, 24.6],
    ["left", -30, -21],
    // Ball at the body: he steps aside for a forehand.
    ["right", 0, -9],
    ["left", 0, 9],
  ] as const)("%s-handed, ball at x = %i: stands at x = %s", (handedness, x, expected) => {
    const arrival = resolveArrival(
      {
        ...SITUATION,
        player: fastPlayer({ handedness }),
        optimalHitPoint: { x, y: -119 },
        flightTime: 3,
      },
      BALANCING,
    );
    expect(arrival.distanceCovered).toBeCloseTo(Math.abs(expected), 10);
    expect(arrival.endPosition).toEqual({
      x: Math.sign(expected) * Math.round(Math.abs(expected)),
      y: -119,
    });
  });

  it("gives whole decimeters within the run-off and the same result on both halves", async () => {
    const coordinate = fc.record({
      x: fc.integer({ min: -78, max: 78 }),
      y: fc.integer({ min: -183, max: -1 }),
    });
    await fc.assert(
      fc.property(
        coordinate,
        coordinate,
        fc.double({ min: 0, max: 4, noNaN: true }),
        fc.constantFrom<Handedness>("left", "right"),
        (position, optimalHitPoint, flightTime, handedness) => {
          const player = fastPlayer({ handedness });
          const turn = (point: { x: number; y: number }) => ({ x: -point.x + 0, y: -point.y });
          const lower = resolveArrival(
            { player, courtHalf: "lower", position, optimalHitPoint, flightTime },
            BALANCING,
          );
          const upper = resolveArrival(
            {
              player,
              courtHalf: "upper",
              position: turn(position),
              optimalHitPoint: turn(optimalHitPoint),
              flightTime,
            },
            BALANCING,
          );
          const { x, y } = lower.endPosition;
          expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
          expect(Math.abs(x)).toBeLessThanOrEqual(78);
          expect(Math.abs(y)).toBeLessThanOrEqual(183);
          expect(lower.arrivalQuality).toBeGreaterThanOrEqual(0);
          expect(lower.arrivalQuality).toBeLessThanOrEqual(100);
          expect(upper).toEqual({ ...lower, endPosition: turn(lower.endPosition) });
        },
      ),
    );
  });
});
