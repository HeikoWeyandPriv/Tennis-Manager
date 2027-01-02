import { describe, expect, it } from "vitest";
import { TEST_BALANCING } from "../balancing/test-balancing";
import { createTestPlayer } from "../player/test-player";
import { resolveArrival, type Arrival } from "./arrival";
import { flightTime, optimalHitPoint } from "./ball-flight";
import { bestAirShot, airShotInsteadOf, type RallyBall, type Runner } from "./air-shot";

// Own test values, independent of `config/` (ADR 0008). A player of 180 cm meets the ball
// 9 dm to his side and runs 50 dm per second without any reaction time.
const SPAN = { atLowest: 20, atHighest: 30 };
const BALANCING = {
  arrival: {
    optimalDistancePerHeight: { forehand: 0.5, oneHandedBackhand: 0.5, twoHandedBackhand: 0.5 },
    fullQualityTimeReserve: 0.4,
    justInTimeQuality: 40,
    missedDeviationCm: 30,
    bands: { comfortable: 75, underPressure: 50 },
  },
  ballSpeed: {
    rally: {
      power: SPAN,
      topspin: SPAN,
      slice: SPAN,
      dropShot: SPAN,
      lob: SPAN,
      volley: SPAN,
      smash: SPAN,
    },
    serve: { power: SPAN, kick: SPAN, slice: SPAN },
    riskWeight: 0.5,
    skillWeight: 0.5,
    serveFlightTimeFactor: 0.8,
    speedShare: TEST_BALANCING.ballSpeed.speedShare,
  },
  movement: {
    runningSpeed: { atLowest: 5, atHighest: 5 },
    reactionTime: { atLowest: 0, atHighest: 0 },
    followThrough: { rally: 0.5, serve: 0.8 },
  },
  tallPlayer: { fromHeightCm: 190, runningSpeedLossPerCm: 0.004, serveSkillBonusPerCm: 0.5 },
  volley: { minDistanceBeforeBounce: 20, maxLobDistanceBeforeBounce: 30 },
};

/** Straight over the net; flies 120 dm per second and bounces after 2 s. */
const BALL: RallyBall = {
  shotType: "topspin",
  start: { x: 0, y: -130 },
  bouncePoint: { x: 0, y: 110 },
  ballSpeed: 12,
};
/** Stands so that the ball passes at the best distance on his forehand side. */
const runnerAt = (y: number): Runner => ({
  player: createTestPlayer(),
  courtHalf: "upper",
  position: { x: 9, y },
});

describe("bestAirShot", () => {
  it.each([
    // Where he stands he needs no way, so there he has the most time.
    ["in front of the service line", 40, 40],
    ["at the net", 10, 10],
    // The last 20 dm before the bounce are too low.
    ["just before the limit", 89, 89],
    ["behind the limit", 100, 90],
    ["at the baseline", 119, 90],
  ])("meets the ball best %s", (_name, position, y) => {
    expect(bestAirShot(BALL, runnerAt(position), BALANCING)?.volleyPoint).toEqual({ x: 0, y });
  });

  it("takes the place with the most time among those with the best quality", () => {
    // From 19 to 90 dm he reaches the ball with quality 100.
    const airShot = bestAirShot(BALL, runnerAt(60), BALANCING);
    expect(airShot?.volleyPoint.y).toBe(60);
    expect(airShot?.arrival.arrivalQuality).toBe(100);
    expect(airShot?.flightTime).toBeCloseTo(190 / 120, 10);
    expect(airShot?.arrival.timeReserve).toBeCloseTo(190 / 120, 10);
  });

  it("meets a fast ball beside him as late as allowed to win time", () => {
    const fast = { ...BALL, ballSpeed: 24 };
    const runner = { ...runnerAt(90), position: { x: 49, y: 90 } };
    const airShot = bestAirShot(fast, runner, BALANCING);
    const reserve = (y: number): number => (130 + y) / 240 - Math.hypot(40, 90 - y) / 50;
    expect(airShot?.volleyPoint).toEqual({ x: 0, y: 90 });
    expect(airShot?.arrival.timeReserve).toBeCloseTo(reserve(90), 10);
    expect(airShot?.arrival.arrivalQuality).toBeCloseTo(40 + (60 * reserve(90)) / 0.4, 10);
  });

  it("goes where he reaches the ball at all if he is late everywhere", () => {
    // The ball needs 178 / 240 s to y = 48, he covers 37.1 of the 38.8 dm to his place there.
    const fast = { ...BALL, ballSpeed: 24 };
    const runner = { ...runnerAt(40), position: { x: 47, y: 40 } };
    const airShot = bestAirShot(fast, runner, BALANCING);
    const missing = Math.hypot(38, 8) - (50 * 178) / 240;
    expect(airShot?.volleyPoint).toEqual({ x: 0, y: 48 });
    expect(airShot?.arrival.timeReserve).toBe(0);
    expect(airShot?.arrival.arrivalQuality).toBeCloseTo(40 * (1 - missing / 3), 10);
  });

  it("can play a lob only in the last piece of its flight", () => {
    const runner = runnerAt(30);
    expect(bestAirShot(BALL, runner, BALANCING)?.volleyPoint.y).toBe(30);
    const lob = bestAirShot({ ...BALL, shotType: "lob" }, runner, BALANCING);
    // 30 dm before the bounce; he has to run 50 dm for it.
    expect(lob?.volleyPoint).toEqual({ x: 0, y: 80 });
    expect(lob?.arrival.distanceCovered).toBeCloseTo(50, 10);
  });

  it("finds no place if the ball bounces too close to the net", () => {
    const short = { ...BALL, start: { x: 0, y: -60 }, bouncePoint: { x: 0, y: 20 } };
    expect(bestAirShot(short, runnerAt(30), BALANCING)).toBeNull();
    const justLongEnough = { ...short, bouncePoint: { x: 0, y: 21 } };
    expect(bestAirShot(justLongEnough, runnerAt(30), BALANCING)?.volleyPoint).toEqual({
      x: 0,
      y: 1,
    });
  });

  it("follows a diagonal ball and mirrors on the other half", () => {
    // Direction (90, 120) / 150: 50 dm before the bounce are 30 to the side and 40 back.
    const diagonal = { ...BALL, start: { x: -60, y: -30 }, bouncePoint: { x: 30, y: 90 } };
    const upper = bestAirShot(diagonal, { ...runnerAt(50), position: { x: 9, y: 50 } }, BALANCING);
    expect(upper?.volleyPoint).toEqual({ x: 0, y: 50 });
    const turned = {
      ...diagonal,
      start: { x: 60, y: 30 },
      bouncePoint: { x: -30, y: -90 },
    };
    const lower = bestAirShot(
      turned,
      { player: createTestPlayer(), courtHalf: "lower", position: { x: -9, y: -50 } },
      BALANCING,
    );
    expect(lower?.volleyPoint).toEqual({ x: 0, y: -50 });
    expect(lower?.arrival.arrivalQuality).toBe(upper?.arrival.arrivalQuality);
  });
});

describe("airShotInsteadOf", () => {
  it("lets a player at the net reach a deep lob much worse than a short one", () => {
    // Values like the real ones: the relation of ball and player decides.
    const { positions } = TEST_BALANCING;
    const runner = { ...runnerAt(positions.net.distanceFromNet) };
    const bestQuality = (depth: number): number => {
      const lob: RallyBall = {
        shotType: "lob",
        start: { x: 0, y: -119 },
        bouncePoint: { x: 0, y: depth },
        ballSpeed: 14,
      };
      const contactPoint = optimalHitPoint(lob.start, lob.bouncePoint, "lob", TEST_BALANCING);
      const time = flightTime(lob.start, contactPoint, lob.ballSpeed, "lob", TEST_BALANCING);
      const afterBounce = resolveArrival(
        { ...runner, contactPoint, flightTime: time },
        TEST_BALANCING,
      );
      const airShot = airShotInsteadOf(afterBounce, lob, runner, TEST_BALANCING);
      return (airShot?.arrival ?? afterBounce).arrivalQuality;
    };
    expect(bestQuality(65)).toBe(100);
    expect(bestQuality(105)).toBeLessThan(50);
  });

  /** An arrival after the bounce with this quality. */
  const afterBounceWith = (arrivalQuality: number): Arrival => ({
    ...resolveArrival(
      { ...runnerAt(119), contactPoint: { x: 0, y: 140 }, flightTime: 2.25 },
      BALANCING,
    ),
    arrivalQuality,
  });

  it.each([
    ["better", 99.9, true],
    ["just as well", 100, false],
  ])(
    "compares both places: takes the ball out of the air if he reaches the ball %s there",
    (_name, quality, isAirShot) => {
      const airShot = airShotInsteadOf(afterBounceWith(quality), BALL, runnerAt(40), BALANCING);
      expect(airShot !== null).toBe(isAirShot);
    },
  );

  it("lets a ball bounce that he misses at both places", () => {
    const far = { ...runnerAt(40), position: { x: 78, y: 183 } };
    const fast = { ...BALL, ballSpeed: 60 };
    expect(bestAirShot(fast, far, BALANCING)?.arrival.arrivalQuality).toBe(0);
    expect(airShotInsteadOf(afterBounceWith(0), fast, far, BALANCING)).toBeNull();
  });
});
