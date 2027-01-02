import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { TEST_BALANCING } from "../balancing/test-balancing";
import { bounceResult, OPPONENT_FIELD } from "../court/court";
import { createRngStreams, nextFloat, type RngStreams } from "../rng/rng";
import { executeShot, executionModel, type ShotToExecute } from "./execution";
import { rallyTarget } from "./target-choice";

const POWER = TEST_BALANCING.ballSpeed.rally.power;

const SHOT: ShotToExecute = {
  skill: 60,
  risk: 50,
  arrivalQuality: 100,
  ballSpeedSpan: POWER,
  lowestSpeedShare: 1,
  hitterHalf: "lower",
  start: { x: 10, y: -120 },
  targetPoint: { x: -20, y: 60 },
};

/** Never hits the net by the first draw, so that only the scatter decides. */
const WITHOUT_NET = {
  ...TEST_BALANCING,
  net: { ...TEST_BALANCING.net, probability: { atLowest: 0, atHighest: 0 } },
};
const ALWAYS_NET = {
  ...TEST_BALANCING,
  net: { ...TEST_BALANCING.net, probability: { atLowest: 1, atHighest: 1 } },
};

/** Fails the test if the ball ended in the net. */
function bouncePointOf(shot: ShotToExecute, rngStreams: RngStreams) {
  const { ballEnd } = executeShot(shot, rngStreams, WITHOUT_NET);
  if (ballEnd.kind === "net") {
    throw new Error("Unexpected net ball.");
  }
  return ballEnd.bouncePoint;
}

describe("executionModel", () => {
  it("returns all intermediate values after a good arrival, without surcharge", () => {
    const { net, scatter, ballSpeed } = executionModel(SHOT, TEST_BALANCING);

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

  it("adds the surcharges after a poor arrival", () => {
    const poor = executionModel({ ...SHOT, arrivalQuality: 20 }, TEST_BALANCING);
    // Shortfall (50 - 20) / 50 = 0.6, squared 0.36.
    expect(poor.net.surcharge).toBeCloseTo(0.162, 10);
    expect(poor.net.result).toBeCloseTo(0.204943, 5);
    expect(poor.scatter.surcharge).toBeCloseTo(1.72, 10);
    expect(poor.scatter.result).toBeCloseTo(19.78647, 4);
  });

  it.each([
    [0, 0.45, 3],
    [25, 0.1125, 1.5],
    [49.999, 0, 1],
    [50, 0, 1],
    [80, 0, 1],
  ])("arrival quality %s has the surcharges +%s and ×%s", (arrivalQuality, net, scatter) => {
    const model = executionModel({ ...SHOT, arrivalQuality }, TEST_BALANCING);
    expect(model.net.surcharge).toBeCloseTo(net, 6);
    expect(model.scatter.surcharge).toBeCloseTo(scatter, 6);
  });

  // Full speed 34.4 m/s; below the threshold of 75 linear down to 60 % of it.
  it.each([
    [0, 0.6],
    [25, 0.733333],
    [50, 0.866667],
    [74, 0.994667],
    [75, 1],
    [100, 1],
  ])("arrival quality %s leaves the speed share %s", (arrivalQuality, share) => {
    const shot = { ...SHOT, arrivalQuality };
    const full = executionModel(shot, TEST_BALANCING);
    const slowed = executionModel({ ...shot, lowestSpeedShare: 0.6 }, TEST_BALANCING);
    expect(slowed.ballSpeed.result).toBeCloseTo(34.4 * share, 4);
    // With a share of 1 the rule has no effect, not even by rounding.
    expect(full.ballSpeed.result).toBe(executionModel(SHOT, TEST_BALANCING).ballSpeed.result);
    // Only the result changes: no intermediate value, no net probability, no scatter.
    expect({ ...slowed, ballSpeed: { ...slowed.ballSpeed, result: 0 } }).toEqual({
      ...full,
      ballSpeed: { ...full.ballSpeed, result: 0 },
    });
  });

  it("uses a threshold of its own, not the one of the surcharges", () => {
    const { ballSpeed } = TEST_BALANCING;
    const balancing = {
      ...TEST_BALANCING,
      ballSpeed: { ...ballSpeed, speedShare: { ...ballSpeed.speedShare, belowArrivalQuality: 40 } },
    };
    const speedAt = (arrivalQuality: number): number =>
      executionModel({ ...SHOT, arrivalQuality, lowestSpeedShare: 0.5 }, balancing).ballSpeed
        .result;
    expect(speedAt(40)).toBeCloseTo(34.4, 10);
    expect(speedAt(20)).toBeCloseTo(34.4 * 0.75, 10);
  });

  it.each([
    [0, 32.4],
    [10, 32.8],
    [50, 34.4],
    [100, 36.4],
  ])("risk %i gives %s m/s", (risk, expected) => {
    expect(executionModel({ ...SHOT, risk }, TEST_BALANCING).ballSpeed.result).toBeCloseTo(
      expected,
      10,
    );
  });

  it("every bit more risk means a faster ball and more net balls, but the same scatter", () => {
    let previous = executionModel({ ...SHOT, risk: 0 }, TEST_BALANCING);
    for (let risk = 1; risk <= 100; risk++) {
      const model = executionModel({ ...SHOT, risk }, TEST_BALANCING);
      expect(model.ballSpeed.result).toBeGreaterThan(previous.ballSpeed.result);
      expect(model.net.result).toBeGreaterThan(previous.net.result);
      expect(model.scatter).toEqual(previous.scatter);
      previous = model;
    }
  });

  it("accepts a serve skill above 100 and stays within the speeds up to risk 50", () => {
    const model = executionModel({ ...SHOT, skill: 112.5 }, TEST_BALANCING);
    expect(model.ballSpeed.weightedSum).toBeCloseTo(81.25, 10);
    expect(model.ballSpeed.result).toBeLessThan(POWER.atHighest);
    // 0.7 × 112.5 + 0.3 × 50 and 0.6 × 100 + 0.4 × 112.5
    expect(model.net.weightedSum).toBeCloseTo(93.75, 10);
    expect(model.scatter.weightedSum).toBeCloseTo(105, 10);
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
      kind: "net",
      netSpot: { x: -10, y: 0 },
    });
    const fromAbove: ShotToExecute = {
      ...SHOT,
      hitterHalf: "upper",
      start: { x: -10, y: 120 },
      targetPoint: { x: 20, y: -60 },
    };
    expect(executeShot(fromAbove, createRngStreams(1), ALWAYS_NET).ballEnd).toEqual({
      kind: "net",
      netSpot: { x: 10, y: 0 },
    });
  });

  it("counts a bounce on the own half or on the net line as a net ball", () => {
    // Without scatter the ball lands exactly on its target.
    const exact = {
      ...WITHOUT_NET,
      scatter: { ...TEST_BALANCING.scatter, deviation: { atLowest: 0, atHighest: 0 } },
    };
    const endAt = (y: number) =>
      executeShot({ ...SHOT, targetPoint: { x: 0, y } }, createRngStreams(1), exact).ballEnd.kind;
    expect(endAt(1)).toBe("bounce");
    expect(endAt(0)).toBe("net");
    expect(endAt(-1)).toBe("net");
  });

  it("puts a ball that scatters back onto the own half at the same spot in the net", () => {
    // Arrival quality 0 scatters by more than 30 dm around a target 24 dm behind the net.
    const lower: ShotToExecute = { ...SHOT, arrivalQuality: 0, targetPoint: { x: -8, y: 24 } };
    const upper: ShotToExecute = {
      ...lower,
      hitterHalf: "upper",
      start: { x: -10, y: 120 },
      targetPoint: { x: 8, y: -24 },
    };
    // The line from (10, -120) to (-8, 24) crosses the net at (-5, 0).
    for (const [shot, x] of [
      [lower, -5],
      [upper, 5],
    ] as const) {
      const ends = Array.from({ length: 50 }, (_, seed) => {
        return executeShot(shot, createRngStreams(seed), WITHOUT_NET).ballEnd;
      });
      const netBalls = ends.filter(({ kind }) => kind === "net");
      expect(netBalls.length).toBeGreaterThan(0);
      expect(netBalls.length).toBeLessThan(ends.length);
      for (const end of netBalls) {
        expect(end).toEqual({ kind: "net", netSpot: { x, y: 0 } });
      }
    }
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
          const lower = executeShot(shot, createRngStreams(seed), TEST_BALANCING);
          const upper = executeShot(
            {
              ...shot,
              hitterHalf: "upper",
              start: turn(shot.start),
              targetPoint: turn(shot.targetPoint),
            },
            createRngStreams(seed),
            TEST_BALANCING,
          );
          expect(executeShot(shot, createRngStreams(seed), TEST_BALANCING)).toEqual(lower);

          const { ballEnd } = lower;
          const point = ballEnd.kind === "net" ? ballEnd.netSpot : ballEnd.bouncePoint;
          expect(Number.isInteger(point.x) && Number.isInteger(point.y)).toBe(true);
          expect(Math.abs(point.x)).toBeLessThanOrEqual(78);
          expect(point.y).toBeLessThanOrEqual(183);
          expect(ballEnd.kind === "net" ? point.y === 0 : point.y > 0).toBe(true);
          expect(upper.ballEnd).toEqual(
            ballEnd.kind === "net"
              ? { kind: "net", netSpot: turn(point) }
              : { kind: "bounce", bouncePoint: turn(point) },
          );
        },
      ),
    );
  });

  // Average professional with risk 50, table "Fehler pro Schlag" in docs/design/balancing.md.
  it.each([
    [0.01, 73],
    [20, 37],
    [50, 14],
    [75, 7],
    [100, 6],
  ])(
    "with arrival quality %s about %s percent of the shots are errors",
    (arrivalQuality, percent) => {
      const draws = 20000;
      const { targetPoint } = rallyTarget(
        {
          shotType: "topspin",
          risk: 50,
          arrivalQuality,
          targetSide: "backhand",
          hitterHalf: "lower",
          opponentHandedness: "right",
        },
        TEST_BALANCING,
      );
      const shot: ShotToExecute = { ...SHOT, skill: 50, arrivalQuality, targetPoint };
      let errors = 0;
      let rngStreams = createRngStreams(2026);
      for (let i = 0; i < draws; i++) {
        const { ballEnd, rngStreams: next } = executeShot(shot, rngStreams, TEST_BALANCING);
        const isIn =
          ballEnd.kind === "bounce" &&
          ["in", "lineBall"].includes(bounceResult(ballEnd.bouncePoint, "lower", OPPONENT_FIELD));
        errors += isIn ? 0 : 1;
        rngStreams = next;
      }
      expect(Math.abs((100 * errors) / draws - percent)).toBeLessThan(3);
    },
  );
});
