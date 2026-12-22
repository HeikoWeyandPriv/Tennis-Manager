import { describe, expect, it } from "vitest";
import { createTestPlayer } from "../player/test-player";
import { createRngStreams, nextFloat, type RngStream } from "../rng/rng";
import { chooseRallyShot, chooseServe } from "./shot-choice";
import { shotTypeChances } from "./situation-filter";

// Own test values, independent of `config/` (ADR 0008).
const BALANCING = {
  skill: { sideWeight: 0.5, backhandTypeBonus: 5 },
  situationFilter: {
    shotDemand: { power: 65, topspin: 40, slice: 15, dropShot: 70, lob: 10 },
    feasibilityCurveWidth: 8,
    suitability: { dropShotDistanceScale: 30, lobAndPowerAtNet: 5 },
  },
  targetChoice: {
    lineMargin: {
      rally: { safe: 21, medium: 11, aggressive: 5 },
      serve: { safe: 10, medium: 4 },
    },
    dropShotTacticalDepth: 25,
    safeTargetDepth: { power: 91, topspin: 91, slice: 91, dropShot: 50, lob: 91 },
    depthTransition: { from: 0, to: 50 },
    sideTransition: { from: 40, to: 90 },
    openCourtMaxProbability: 0.8,
  },
};
const DRAWS = 20000;
const START = createRngStreams(4711).pointSimulation;

function shares<T extends { readonly rngStream: RngStream }>(
  choose: (rngStream: RngStream) => T,
  nameOf: (choice: T) => string,
): Record<string, number> {
  const counts: Record<string, number> = {};
  let rngStream: RngStream = START;
  for (let i = 0; i < DRAWS; i++) {
    const choice = choose(rngStream);
    const name = nameOf(choice);
    counts[name] = (counts[name] ?? 0) + 1 / DRAWS;
    rngStream = choice.rngStream;
  }
  return counts;
}

describe("chooseRallyShot", () => {
  const SITUATION = {
    player: createTestPlayer(),
    courtHalf: "lower",
    shotSide: "forehand",
    arrivalQuality: 60,
    opponentHandedness: "right",
    opponentPosition: { x: 41, y: 100 },
    tactics: {
      shotMix: { power: 20, topspin: 55, slice: 17, dropShot: 3, lob: 5 },
      targetSide: { forehand: 50, backhand: 50 },
      risk: "medium",
    },
  } as const;
  const choose = (rngStream: RngStream) => chooseRallyShot(SITUATION, rngStream, BALANCING);

  it("draws shot types and sides as often as their probabilities say", () => {
    const { shotTypeChances: chances } = choose(START);
    const types = shares(choose, (choice) => choice.shotType);
    for (const [type, { probability }] of Object.entries(chances)) {
      expect(Math.abs((types[type] ?? 0) - probability)).toBeLessThan(0.015);
    }
    const sides = shares(choose, (choice) => choice.targetSide);
    expect(Math.abs((sides["forehand"] ?? 0) - 0.8)).toBeLessThan(0.015);
  });

  it("returns the intermediate values of shot and target choice", () => {
    const choice = choose(START);
    expect(choice.shotTypeChances).toEqual(
      shotTypeChances(
        {
          player: SITUATION.player,
          shotSide: "forehand",
          arrivalQuality: 60,
          opponentDistanceFromNet: 100,
          shotMix: SITUATION.tactics.shotMix,
        },
        BALANCING,
      ),
    );
    expect(choice.targetSideProbabilities.forehand).toBeCloseTo(0.8, 10);
    expect(choice.lineMargin).toBe(11);
  });

  it("aims at the drawn side with the drawn shot type and the risk of the tactics", () => {
    const tactics = {
      shotMix: { power: 0, topspin: 0, slice: 0, dropShot: 100, lob: 0 },
      targetSide: { forehand: 0, backhand: 100 },
      risk: "aggressive",
    } as const;
    const situation = { ...SITUATION, arrivalQuality: 100, tactics };
    const choice = chooseRallyShot(situation, START, BALANCING);
    expect(choice).toMatchObject({
      shotType: "dropShot",
      targetSide: "backhand",
      lineMargin: 5,
      targetPoint: { x: 36, y: 25 },
    });
  });

  it("uses exactly two draws and gives the same result for the same stream", () => {
    expect(choose(START)).toEqual(choose(START));
    expect(choose(START).rngStream).toEqual(nextFloat(nextFloat(START).rngStream).rngStream);
  });
});

describe("chooseServe", () => {
  const SITUATION = {
    courtHalf: "upper",
    serviceSide: "deuce",
    receiverHandedness: "right",
    tactics: {
      serveMix: { power: 50, kick: 30, slice: 20 },
      targetSide: { forehand: 25, backhand: 75 },
      risk: "medium",
    },
  } as const;
  const choose = (rngStream: RngStream) => chooseServe(SITUATION, rngStream, BALANCING);

  it("draws serve types and sides directly from the tactics", () => {
    const types = shares(choose, (choice) => choice.serveType);
    expect(Math.abs((types["power"] ?? 0) - 0.5)).toBeLessThan(0.015);
    expect(Math.abs((types["kick"] ?? 0) - 0.3)).toBeLessThan(0.015);
    expect(Math.abs((types["slice"] ?? 0) - 0.2)).toBeLessThan(0.015);
    const sides = shares(choose, (choice) => choice.targetSide);
    expect(Math.abs((sides["forehand"] ?? 0) - 0.25)).toBeLessThan(0.015);
  });

  it("returns side probabilities, line margin and the target of the drawn side", () => {
    const choice = choose(START);
    expect(choice.targetSideProbabilities).toEqual({ forehand: 0.25, backhand: 0.75 });
    expect(choice.lineMargin).toBe(4);
    // Mirrored for the upper half: wide is x = 37, middle is x = 4.
    expect(choice.targetPoint).toEqual({ x: choice.targetSide === "forehand" ? 37 : 4, y: -60 });
  });

  it("uses exactly two draws and gives the same result for the same stream", () => {
    expect(choose(START)).toEqual(choose(START));
    expect(choose(START).rngStream).toEqual(nextFloat(nextFloat(START).rngStream).rngStream);
  });
});
