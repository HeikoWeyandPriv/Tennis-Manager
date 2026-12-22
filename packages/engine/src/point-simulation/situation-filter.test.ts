import { describe, expect, it } from "vitest";
import { TEST_BALANCING } from "../balancing/test-balancing";
import { createTestPlayer } from "../player/test-player";
import { filterShotTypes, suitability } from "./situation-filter";

const BASELINE = 119;

/** Calculated example of docs/design/balancing.md ("Situationsfilter"): the big server. */
const SITUATION = {
  player: createTestPlayer({
    technical: { forehand: 65, power: 75, topspin: 50, slice: 45, dropShot: 35, lob: 35 },
  }),
  shotSide: "forehand",
  arrivalQuality: 20,
  opponentDistanceFromNet: BASELINE,
  shotMix: TEST_BALANCING.defaultTactics.rally.shotMix,
} as const;

describe("suitability", () => {
  it.each([
    ["dropShot", 89, 0.367879],
    ["dropShot", 119, 1],
    ["dropShot", 149, 2.718282],
    ["lob", 0, 5],
    ["lob", 59.5, 3],
    ["lob", 119, 1],
    ["lob", 150, 1],
    ["power", 0, 5],
    ["power", 59.5, 3],
    ["power", 119, 1],
    ["power", 150, 1],
    ["topspin", 0, 1],
    ["topspin", 150, 1],
    ["slice", 0, 1],
    ["slice", 150, 1],
  ] as const)("%s against an opponent %s dm from the net: %s", (shotType, distance, expected) => {
    expect(suitability(shotType, distance, TEST_BALANCING)).toBeCloseTo(expected, 5);
  });
});

describe("filterShotTypes", () => {
  it.each([
    ["power", 20, 51.5, 0.01912, 0.02075],
    ["topspin", 55, 39, 0.0851, 0.2539],
    ["slice", 17, 16.5, 0.60766, 0.56039],
    ["dropShot", 3, 76.5, 0.00086, 0.00014],
    ["lob", 5, 16.5, 0.60766, 0.16482],
  ] as const)(
    "%s in the example of the big server",
    (shotType, percentage, demand, feasibility, probability) => {
      const chance = filterShotTypes(SITUATION, TEST_BALANCING)[shotType];
      expect(chance.shotMixPercentage).toBe(percentage);
      expect(chance.personalShotDemand).toBeCloseTo(demand, 10);
      expect(chance.feasibility).toBeCloseTo(feasibility, 4);
      expect(chance.suitability).toBeCloseTo(1, 10);
      expect(chance.probability).toBeCloseTo(probability, 4);
    },
  );

  it("adds up to 1 and includes the suitability", () => {
    const atNet = filterShotTypes({ ...SITUATION, opponentDistanceFromNet: 0 }, TEST_BALANCING);
    const atBaseline = filterShotTypes(SITUATION, TEST_BALANCING);
    const sum = Object.values(atNet).reduce((total, { probability }) => total + probability, 0);
    expect(sum).toBeCloseTo(1, 10);
    // Compared with a slice, whose suitability is always 1.
    const ratio = (values: typeof atNet, type: "lob" | "power" | "dropShot") =>
      values[type].probability / values.slice.probability;
    expect(ratio(atNet, "lob") / ratio(atBaseline, "lob")).toBeCloseTo(5, 10);
    expect(ratio(atNet, "power") / ratio(atBaseline, "power")).toBeCloseTo(5, 10);
    expect(ratio(atNet, "dropShot") / ratio(atBaseline, "dropShot")).toBeCloseTo(
      Math.exp(-BASELINE / 30),
      10,
    );
  });

  it("uses the skills of the side the ball is played on", () => {
    // Two-handed bonus of 5 on power and topspin: they are 3 above the own average.
    const player = createTestPlayer();
    const chances = filterShotTypes({ ...SITUATION, player, shotSide: "backhand" }, TEST_BALANCING);
    expect(chances.power.personalShotDemand).toBeCloseTo(62, 10);
    expect(chances.slice.personalShotDemand).toBeCloseTo(17, 10);
  });
});
