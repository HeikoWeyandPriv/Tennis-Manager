import { describe, expect, it } from "vitest";
import { TEST_BALANCING } from "../balancing/test-balancing";
import { serviceBox } from "../court/court";
import { rallyTarget, serveTarget, targetSideProbabilities } from "./target-choice";

// Changed where two start values would lead to the same target: the safe depths of most shot
// types are equal. The margin at risk 50 is changed so that half of the side is a whole number.
const { lineMargin, safeTargetDepth } = TEST_BALANCING.targetChoice;
const BALANCING = {
  targetChoice: {
    ...TEST_BALANCING.targetChoice,
    lineMargin: { ...lineMargin, rally: { ...lineMargin.rally, atRisk50: 11 } },
    safeTargetDepth: { ...safeTargetDepth, power: 90, slice: 92, lob: 93, volley: 94, smash: 95 },
  },
};

describe("targetSideProbabilities", () => {
  const BALANCED = { forehand: 50, backhand: 50 };

  it.each([
    // Right-handed opponent on the upper half: his forehand is on the left of the picture.
    ["upper", "right", 0, 0.5],
    ["upper", "right", -41, 0.2],
    ["upper", "right", 41, 0.8],
    ["upper", "right", -1, 1 / (1 + 4 ** (1 / 41))],
    ["upper", "right", -20.5, 1 / 3],
    ["upper", "right", 20.5, 2 / 3],
    // Behind the sideline the influence does not grow any more.
    ["upper", "right", 70, 0.8],
    ["upper", "left", -41, 0.8],
    ["upper", "left", 41, 0.2],
    ["lower", "right", -41, 0.8],
    ["lower", "right", 41, 0.2],
    ["lower", "left", -41, 0.2],
    ["lower", "left", 41, 0.8],
  ] as const)(
    "%s half, %s-handed, at x = %s: forehand %s",
    (opponentHalf, opponentHandedness, x, forehand) => {
      const opponentPosition = { x, y: opponentHalf === "upper" ? 119 : -119 };
      const sides = targetSideProbabilities(
        { targetSideMix: BALANCED, opponentHalf, opponentHandedness, opponentPosition },
        BALANCING,
      );
      expect(sides.forehand).toBeCloseTo(forehand, 10);
      expect(sides.backhand).toBeCloseTo(1 - forehand, 10);
    },
  );

  it.each([
    // The free side counts four times as much (issue #165): 280 : 30 and 120 : 70.
    [70, 41, 280 / 310],
    [30, 41, 120 / 190],
    [70, 0, 0.7],
    [100, -41, 1],
    [0, 41, 0],
  ])("tactics with %s percent forehand, opponent at x = %s: forehand %s", (mix, x, forehand) => {
    const sides = targetSideProbabilities(
      {
        targetSideMix: { forehand: mix, backhand: 100 - mix },
        opponentHalf: "upper",
        opponentHandedness: "right",
        opponentPosition: { x, y: 119 },
      },
      BALANCING,
    );
    expect(sides.forehand).toBeCloseTo(forehand, 10);
  });
});

describe("rallyTarget", () => {
  const SITUATION = {
    shotType: "topspin",
    risk: 50,
    arrivalQuality: 100,
    targetSide: "backhand",
    hitterHalf: "lower",
    opponentHandedness: "right",
  } as const;

  it.each([
    // Safe target, half of the depth, full depth, half of the side, full side.
    [0, 0, 91],
    [25, 0, 100],
    [40, 0, 106],
    [50, 3, 108],
    [65, 15, 108],
    [90, 30, 108],
    [100, 30, 108],
  ])("with arrival quality %s is (%i, %i)", (arrivalQuality, x, y) => {
    expect(rallyTarget({ ...SITUATION, arrivalQuality }, BALANCING).targetPoint).toEqual({ x, y });
  });

  it.each([
    [0, 22, 19, 97],
    [25, 16.5, 25, 103],
    [50, 11, 30, 108],
    [75, 5.5, 36, 114],
    // Exactly at both lines (issue #215).
    [100, 0, 41, 119],
  ])("with risk %i keeps %s dm from the lines", (risk, lineMargin, x, y) => {
    expect(rallyTarget({ ...SITUATION, risk }, BALANCING)).toEqual({
      lineMargin,
      targetPoint: { x, y },
    });
  });

  it("never moves away from the lines with more risk", () => {
    let previous = rallyTarget({ ...SITUATION, risk: 0 }, TEST_BALANCING);
    for (let risk = 1; risk <= 100; risk++) {
      const target = rallyTarget({ ...SITUATION, risk }, TEST_BALANCING);
      expect(target.lineMargin).toBeLessThan(previous.lineMargin);
      expect(target.targetPoint.x).toBeGreaterThanOrEqual(previous.targetPoint.x);
      expect(target.targetPoint.y).toBeGreaterThanOrEqual(previous.targetPoint.y);
      previous = target;
    }
  });

  it("keeps the depth of a drop shot at any risk", () => {
    const targetAt = (risk: number) =>
      rallyTarget({ ...SITUATION, shotType: "dropShot", risk }, BALANCING).targetPoint;
    expect(targetAt(0)).toEqual({ x: 19, y: 25 });
    expect(targetAt(100)).toEqual({ x: 41, y: 25 });
  });

  it.each([
    ["power", 90, 108],
    ["topspin", 91, 108],
    ["slice", 92, 108],
    ["dropShot", 50, 25],
    ["lob", 93, 108],
    ["volley", 94, 108],
    ["smash", 95, 108],
  ] as const)("%s goes %i dm deep after a poor and %i after a good arrival", (type, safe, deep) => {
    const poor = rallyTarget({ ...SITUATION, shotType: type, arrivalQuality: 0 }, BALANCING);
    const good = rallyTarget({ ...SITUATION, shotType: type }, BALANCING);
    expect(poor.targetPoint).toEqual({ x: 0, y: safe });
    expect(good.targetPoint).toEqual({ x: 30, y: deep });
  });

  it.each([
    ["lower", "right", "forehand", -30, 108],
    ["lower", "right", "backhand", 30, 108],
    ["lower", "left", "forehand", 30, 108],
    ["lower", "left", "backhand", -30, 108],
    ["upper", "right", "forehand", 30, -108],
    ["upper", "right", "backhand", -30, -108],
    ["upper", "left", "forehand", -30, -108],
    ["upper", "left", "backhand", 30, -108],
  ] as const)(
    "from the %s half to a %s-handed opponent, %s: (%i, %i)",
    (hitterHalf, opponentHandedness, targetSide, x, y) => {
      const situation = { ...SITUATION, hitterHalf, opponentHandedness, targetSide };
      expect(rallyTarget(situation, BALANCING).targetPoint).toEqual({ x, y });
    },
  );
});

describe("serveTarget", () => {
  it.each([
    // The box on the deuce side is on the left of the server: wide is x = -37, middle -4.
    ["deuce", "right", "forehand", 50, -37, 60],
    ["deuce", "right", "backhand", 50, -4, 60],
    ["deuce", "left", "forehand", 50, -4, 60],
    ["deuce", "left", "backhand", 50, -37, 60],
    ["advantage", "right", "forehand", 50, 4, 60],
    ["advantage", "right", "backhand", 50, 37, 60],
    ["advantage", "left", "forehand", 50, 37, 60],
    ["advantage", "left", "backhand", 50, 4, 60],
    ["deuce", "right", "forehand", 10, -31, 54],
    ["deuce", "right", "backhand", 10, -10, 54],
    ["advantage", "right", "forehand", 10, 10, 54],
    ["advantage", "right", "backhand", 10, 31, 54],
    // Exactly at the lines of the service box.
    ["deuce", "right", "forehand", 100, -41, 64],
    ["deuce", "right", "backhand", 100, 0, 64],
  ] as const)(
    "%s side, %s-handed receiver, %s, risk %i: (%i, %i)",
    (serviceSide, receiverHandedness, targetSide, risk, x, y) => {
      const shared = { serviceSide, receiverHandedness, targetSide, risk };
      const lineMargin = { 10: 10, 50: 4, 100: 0 }[risk];
      expect(serveTarget({ ...shared, serverHalf: "lower" }, BALANCING)).toEqual({
        lineMargin,
        targetPoint: { x, y },
      });
      expect(serveTarget({ ...shared, serverHalf: "upper" }, BALANCING)).toEqual({
        lineMargin,
        // Adding 0 turns -0 into 0.
        targetPoint: { x: -x + 0, y: -y },
      });
    },
  );

  it.each([
    ["deuce", "forehand"],
    ["deuce", "backhand"],
    ["advantage", "forehand"],
    ["advantage", "backhand"],
  ] as const)(
    "lies in the service box at any risk and gets closer to its lines: %s side, %s",
    (serviceSide, targetSide) => {
      const box = serviceBox(serviceSide);
      const targetAt = (risk: number) =>
        serveTarget(
          { serviceSide, targetSide, risk, serverHalf: "lower", receiverHandedness: "right" },
          TEST_BALANCING,
        );
      let previousMargin = Infinity;
      for (let risk = 0; risk <= 100; risk++) {
        const { lineMargin, targetPoint } = targetAt(risk);
        expect(lineMargin).toBeLessThan(previousMargin);
        expect(targetPoint.x).toBeGreaterThanOrEqual(box.minX);
        expect(targetPoint.x).toBeLessThanOrEqual(box.maxX);
        expect(targetPoint.y).toBeGreaterThan(0);
        expect(targetPoint.y).toBeLessThanOrEqual(box.maxDepth);
        previousMargin = lineMargin;
      }
    },
  );
});
