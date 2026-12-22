import { describe, expect, it } from "vitest";
import { createTestPlayer } from "../player/test-player";
import { shotTypeChances, suitability } from "./situation-filter";

// Values of the calculated example in docs/design/balancing.md ("Situationsfilter").
const BALANCING = {
  skill: { sideWeight: 0.5, backhandTypeBonus: 5 },
  situationFilter: {
    shotDemand: { power: 65, topspin: 40, slice: 15, dropShot: 70, lob: 10 },
    feasibilityCurveWidth: 8,
    suitability: { dropShotDistanceScale: 30, lobAndPowerAtNet: 5 },
  },
};
const SHOT_MIX = { power: 20, topspin: 55, slice: 17, dropShot: 3, lob: 5 };
const BASELINE = 119;

const SITUATION = {
  player: createTestPlayer({
    technical: { forehand: 65, power: 75, topspin: 50, slice: 45, dropShot: 35, lob: 35 },
  }),
  shotSide: "forehand",
  arrivalQuality: 20,
  opponentDistanceFromNet: BASELINE,
  shotMix: SHOT_MIX,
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
    expect(suitability(shotType, distance, BALANCING)).toBeCloseTo(expected, 5);
  });
});

describe("shotTypeChances", () => {
  it.each([
    ["power", 20, 51.5, 0.01912, 0.02075],
    ["topspin", 55, 39, 0.0851, 0.2539],
    ["slice", 17, 16.5, 0.60766, 0.56039],
    ["dropShot", 3, 76.5, 0.00086, 0.00014],
    ["lob", 5, 16.5, 0.60766, 0.16482],
  ] as const)(
    "%s in the example of the big server",
    (shotType, percentage, demand, feasibility, probability) => {
      const chance = shotTypeChances(SITUATION, BALANCING)[shotType];
      expect(chance.shotMixPercentage).toBe(percentage);
      expect(chance.personalShotDemand).toBeCloseTo(demand, 10);
      expect(chance.feasibility).toBeCloseTo(feasibility, 4);
      expect(chance.suitability).toBeCloseTo(1, 10);
      expect(chance.probability).toBeCloseTo(probability, 4);
    },
  );

  it("adds up to 1 and includes the suitability", () => {
    const atNet = shotTypeChances({ ...SITUATION, opponentDistanceFromNet: 0 }, BALANCING);
    const atBaseline = shotTypeChances(SITUATION, BALANCING);
    const sum = Object.values(atNet).reduce((total, { probability }) => total + probability, 0);
    expect(sum).toBeCloseTo(1, 10);
    // Against a net player the lob counts five times as much as a slice.
    const ratio = (chances: typeof atNet) => chances.lob.probability / chances.slice.probability;
    expect(ratio(atNet) / ratio(atBaseline)).toBeCloseTo(5, 10);
  });

  it("uses the skills of the side the ball is played on", () => {
    // Two-handed bonus of 5 on power and topspin: they are 3 above the own average.
    const player = createTestPlayer();
    const chances = shotTypeChances({ ...SITUATION, player, shotSide: "backhand" }, BALANCING);
    expect(chances.power.personalShotDemand).toBeCloseTo(62, 10);
    expect(chances.slice.personalShotDemand).toBeCloseTo(17, 10);
  });
});
