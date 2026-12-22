import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { bounceResult, OPPONENT_FIELD } from "../court/court";
import { createRngStreams, nextFloat, type RngStreams } from "../rng/rng";
import { executeShot, executionModel, type ShotToExecute } from "./execution";
import { rallyTarget } from "./target-choice";

// Start values of docs/design/balancing.md, because the estimate "Fehler pro Schlag" there
// is tested below. Written out here, independent of `config/` (ADR 0008).
const BALANCING = {
  riskValue: { safe: 10, medium: 50, aggressive: 90 },
  ballSpeed: {
    rally: {
      power: { atLowest: 30, atHighest: 38 },
      topspin: { atLowest: 22, atHighest: 30 },
      slice: { atLowest: 18, atHighest: 24 },
      dropShot: { atLowest: 10, atHighest: 12 },
      lob: { atLowest: 12, atHighest: 16 },
    },
    serve: {
      power: { atLowest: 45, atHighest: 55 },
      kick: { atLowest: 35, atHighest: 42 },
      slice: { atLowest: 38, atHighest: 46 },
    },
    riskWeight: 0.5,
    skillWeight: 0.5,
    serveFlightTimeFactor: 0.8,
  },
  scatter: {
    deviation: { atLowest: 15, atHighest: 2 },
    arrivalQualityWeight: 0.6,
    skillWeight: 0.4,
    curve: { center: 50, width: 14 },
  },
  net: {
    probability: { atLowest: 0.25, atHighest: 0.02 },
    skillWeight: 0.7,
    safetyWeight: 0.3,
    curve: { center: 35, width: 10 },
  },
  poorArrival: {
    belowArrivalQuality: 50,
    maxScatterFactor: 3,
    maxNetProbabilityIncrease: 0.45,
  },
  targetChoice: {
    lineMargin: {
      rally: { safe: 20, medium: 12, aggressive: 5 },
      serve: { safe: 10, medium: 4 },
    },
    dropShotTacticalDepth: 25,
    safeTargetDepth: { power: 91, topspin: 91, slice: 91, dropShot: 50, lob: 91 },
    depthTransition: { from: 0, to: 50 },
    sideTransition: { from: 40, to: 90 },
    openCourtMaxProbability: 0.8,
  },
};
const POWER = BALANCING.ballSpeed.rally.power;

const SHOT: ShotToExecute = {
  skill: 60,
  risk: "medium",
  arrivalQuality: 100,
  ballSpeedSpan: POWER,
  hitterHalf: "lower",
  start: { x: 10, y: -120 },
  targetPoint: { x: -20, y: 60 },
};

/** Never hits the net by the first draw, so that only the scatter decides. */
const WITHOUT_NET = {
  ...BALANCING,
  net: { ...BALANCING.net, probability: { atLowest: 0, atHighest: 0 } },
};
const ALWAYS_NET = {
  ...BALANCING,
  net: { ...BALANCING.net, probability: { atLowest: 1, atHighest: 1 } },
};

/** Fails the test if the ball ended in the net. */
function bouncePointOf(shot: ShotToExecute, rngStreams: RngStreams, balancing = WITHOUT_NET) {
  const { ballEnd } = executeShot(shot, rngStreams, balancing);
  if (ballEnd.type === "net") {
    throw new Error("Unexpected net ball.");
  }
  return ballEnd.bouncePoint;
}

describe("executionModel", () => {
  it("returns all intermediate values after a good arrival, without surcharge", () => {
    const { net, scatter, ballSpeed } = executionModel(SHOT, BALANCING);

    expect(net.contributions.skill).toBeCloseTo(42, 10);
    expect(net.contributions.safety).toBeCloseTo(15, 10);
    expect(net.weightedSum).toBeCloseTo(57, 10);
    expect(net.surcharge).toBe(0);
    expect(net.result).toBeCloseTo(0.042943, 5);

    expect(scatter.contributions.arrivalQuality).toBeCloseTo(60, 10);
    expect(scatter.contributions.skill).toBeCloseTo(24, 10);
    expect(scatter.weightedSum).toBeCloseTo(84, 10);
    expect(scatter.surcharge).toBe(1);
    expect(scatter.result).toBeCloseTo(3.053257, 5);

    expect(ballSpeed.contributions).toEqual({ risk: 25, skill: 30 });
    expect(ballSpeed.weightedSum).toBeCloseTo(55, 10);
    expect(ballSpeed.result).toBeCloseTo(34.4, 10);
  });

  it("adds the surcharges after a poor arrival, but not to the ball speed", () => {
    const poor = executionModel({ ...SHOT, arrivalQuality: 20 }, BALANCING);
    // Shortfall (50 - 20) / 50 = 0.6, squared 0.36.
    expect(poor.net.surcharge).toBeCloseTo(0.162, 10);
    expect(poor.net.result).toBeCloseTo(0.204943, 5);
    expect(poor.scatter.surcharge).toBeCloseTo(1.72, 10);
    expect(poor.scatter.result).toBeCloseTo(19.78647, 4);
    expect(poor.ballSpeed).toEqual(executionModel(SHOT, BALANCING).ballSpeed);
  });

  it.each([
    [0, 0.45, 3],
    [25, 0.1125, 1.5],
    [49.999, 0, 1],
    [50, 0, 1],
    [80, 0, 1],
  ])("arrival quality %s has the surcharges +%s and ×%s", (arrivalQuality, net, scatter) => {
    const model = executionModel({ ...SHOT, arrivalQuality }, BALANCING);
    expect(model.net.surcharge).toBeCloseTo(net, 6);
    expect(model.scatter.surcharge).toBeCloseTo(scatter, 6);
  });

  it.each([
    ["safe", 32.8],
    ["medium", 34.4],
    ["aggressive", 36],
  ] as const)("%s risk gives %s m/s", (risk, expected) => {
    expect(executionModel({ ...SHOT, risk }, BALANCING).ballSpeed.result).toBeCloseTo(expected, 10);
  });

  it("more risk means more net balls, but the same scatter", () => {
    const safe = executionModel({ ...SHOT, risk: "safe" }, BALANCING);
    const aggressive = executionModel({ ...SHOT, risk: "aggressive" }, BALANCING);
    expect(aggressive.net.result).toBeGreaterThan(safe.net.result);
    expect(aggressive.scatter).toEqual(safe.scatter);
  });

  it("accepts a serve skill above 100 and stays within the speeds up to medium risk", () => {
    const model = executionModel({ ...SHOT, skill: 112.5 }, BALANCING);
    expect(model.ballSpeed.weightedSum).toBeCloseTo(81.25, 10);
    expect(model.ballSpeed.result).toBeLessThan(POWER.atHighest);
  });
});

describe("executeShot", () => {
  it("scatters the bounce points normally around the target", () => {
    const draws = 20000;
    const { result: deviation } = executionModel(SHOT, WITHOUT_NET).scatter;
    const offsets = { x: [] as number[], y: [] as number[] };
    let rngStreams = createRngStreams(99);
    for (let i = 0; i < draws; i++) {
      const point = bouncePointOf(SHOT, rngStreams);
      offsets.x.push(point.x - SHOT.targetPoint.x);
      offsets.y.push(point.y - SHOT.targetPoint.y);
      rngStreams = executeShot(SHOT, rngStreams, WITHOUT_NET).rngStreams;
    }
    for (const values of [offsets.x, offsets.y]) {
      const mean = values.reduce((sum, value) => sum + value, 0) / draws;
      const variance = values.reduce((sum, value) => sum + value * value, 0) / draws;
      expect(Math.abs(mean)).toBeLessThan(0.1);
      // Rounding to whole decimeters adds a twelfth to the variance.
      expect(Math.sqrt(variance - 1 / 12)).toBeCloseTo(deviation, 1);
    }
    // Sideways and lengthwise are drawn independently.
    const covariance = offsets.x.reduce((sum, x, i) => sum + x * (offsets.y[i] ?? 0), 0) / draws;
    expect(Math.abs(covariance)).toBeLessThan(0.3);
  });

  it("gets stuck where the line from start to target crosses the net", () => {
    // From (10, -120) to (-20, 60): two thirds of the way are at (-10, 0).
    expect(executeShot(SHOT, createRngStreams(1), ALWAYS_NET).ballEnd).toEqual({
      type: "net",
      netPoint: { x: -10, y: 0 },
    });
    const fromAbove: ShotToExecute = {
      ...SHOT,
      hitterHalf: "upper",
      start: { x: -10, y: 120 },
      targetPoint: { x: 20, y: -60 },
    };
    expect(executeShot(fromAbove, createRngStreams(1), ALWAYS_NET).ballEnd).toEqual({
      type: "net",
      netPoint: { x: 10, y: 0 },
    });
  });

  it("counts a bounce on the own half or on the net line as a net ball", () => {
    // Without scatter the ball lands exactly on its target.
    const exact = {
      ...WITHOUT_NET,
      scatter: { ...BALANCING.scatter, deviation: { atLowest: 0, atHighest: 0 } },
    };
    const endAt = (y: number) =>
      executeShot({ ...SHOT, targetPoint: { x: 0, y } }, createRngStreams(1), exact).ballEnd.type;
    expect(endAt(1)).toBe("bounce");
    expect(endAt(0)).toBe("net");
    expect(endAt(-1)).toBe("net");
  });

  it("draws the net from pointSimulation and the scatter from bouncePoint", () => {
    const before = createRngStreams(5);
    const over = executeShot(SHOT, before, WITHOUT_NET).rngStreams;
    expect(over.pointSimulation).toEqual(nextFloat(before.pointSimulation).rngStream);
    expect(over.bouncePoint).toEqual(nextFloat(nextFloat(before.bouncePoint).rngStream).rngStream);
    expect(over.matchStart).toEqual(before.matchStart);

    const stuck = executeShot(SHOT, before, ALWAYS_NET).rngStreams;
    expect(stuck).toEqual({ ...before, pointSimulation: over.pointSimulation });
  });

  it("gives whole decimeters within the run-off, mirrored on the other half", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 2 ** 32 - 1 }),
        fc.integer({ min: -41, max: 41 }),
        fc.integer({ min: 1, max: 119 }),
        fc.double({ min: 0, max: 100, noNaN: true }),
        (seed, x, y, arrivalQuality) => {
          const turn = (point: { x: number; y: number }) => ({
            x: -point.x + 0,
            y: -point.y + 0,
          });
          const shot = { ...SHOT, arrivalQuality, targetPoint: { x, y } };
          const lower = executeShot(shot, createRngStreams(seed), BALANCING);
          const upper = executeShot(
            {
              ...shot,
              hitterHalf: "upper",
              start: turn(shot.start),
              targetPoint: turn(shot.targetPoint),
            },
            createRngStreams(seed),
            BALANCING,
          );
          expect(executeShot(shot, createRngStreams(seed), BALANCING)).toEqual(lower);

          const { ballEnd } = lower;
          const point = ballEnd.type === "net" ? ballEnd.netPoint : ballEnd.bouncePoint;
          expect(Number.isInteger(point.x) && Number.isInteger(point.y)).toBe(true);
          expect(Math.abs(point.x)).toBeLessThanOrEqual(78);
          expect(point.y).toBeLessThanOrEqual(183);
          expect(ballEnd.type === "net" ? point.y === 0 : point.y > 0).toBe(true);
          expect(upper.ballEnd).toEqual(
            ballEnd.type === "net"
              ? { type: "net", netPoint: turn(point) }
              : { type: "bounce", bouncePoint: turn(point) },
          );
        },
      ),
    );
  });

  // Average professional with medium risk, table "Fehler pro Schlag" in docs/design/balancing.md.
  it.each([
    [0.01, 73],
    [20, 37],
    [50, 14],
    [75, 7],
    [100, 6],
  ])("with arrival quality %s about %s %% of the shots are errors", (arrivalQuality, percent) => {
    const draws = 20000;
    const { targetPoint } = rallyTarget(
      {
        shotType: "topspin",
        risk: "medium",
        arrivalQuality,
        targetSide: "backhand",
        hitterHalf: "lower",
        opponentHandedness: "right",
      },
      BALANCING,
    );
    const shot: ShotToExecute = { ...SHOT, skill: 50, arrivalQuality, targetPoint };
    let errors = 0;
    let rngStreams = createRngStreams(2026);
    for (let i = 0; i < draws; i++) {
      const { ballEnd, rngStreams: next } = executeShot(shot, rngStreams, BALANCING);
      const isIn =
        ballEnd.type === "bounce" &&
        ["in", "lineBall"].includes(bounceResult(ballEnd.bouncePoint, "lower", OPPONENT_FIELD));
      errors += isIn ? 0 : 1;
      rngStreams = next;
    }
    expect(Math.abs((100 * errors) / draws - percent)).toBeLessThan(3);
  });
});
