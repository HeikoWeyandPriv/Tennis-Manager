import { describe, expect, it } from "vitest";
import { TEST_BALANCING } from "../balancing/test-balancing";
import { rallyTarget, serveTarget, targetSideProbabilities } from "./target-choice";

// Changed where two start values would lead to the same target: the safe depths of most shot
// types are equal. The medium margin is changed so that half of the side is a whole number.
const { lineMargin, safeTargetDepth } = TEST_BALANCING.targetChoice;
const BALANCING = {
  targetChoice: {
    ...TEST_BALANCING.targetChoice,
    lineMargin: { ...lineMargin, rally: { ...lineMargin.rally, medium: 11 } },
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
    risk: "medium",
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
    ["safe", 20, 21, 99],
    ["medium", 11, 30, 108],
    ["aggressive", 5, 36, 114],
  ] as const)("with %s risk keeps %i dm from the lines", (risk, lineMargin, x, y) => {
    expect(rallyTarget({ ...SITUATION, risk }, BALANCING)).toEqual({
      lineMargin,
      targetPoint: { x, y },
    });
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
    ["deuce", "right", "forehand", "medium", -37, 60],
    ["deuce", "right", "backhand", "medium", -4, 60],
    ["deuce", "left", "forehand", "medium", -4, 60],
    ["deuce", "left", "backhand", "medium", -37, 60],
    ["advantage", "right", "forehand", "medium", 4, 60],
    ["advantage", "right", "backhand", "medium", 37, 60],
    ["advantage", "left", "forehand", "medium", 37, 60],
    ["advantage", "left", "backhand", "medium", 4, 60],
    ["deuce", "right", "forehand", "safe", -31, 54],
    ["deuce", "right", "backhand", "safe", -10, 54],
    ["advantage", "right", "forehand", "safe", 10, 54],
    ["advantage", "right", "backhand", "safe", 31, 54],
  ] as const)(
    "%s side, %s-handed receiver, %s, %s: (%i, %i)",
    (serviceSide, receiverHandedness, targetSide, risk, x, y) => {
      const shared = { serviceSide, receiverHandedness, targetSide, risk };
      const lineMargin = risk === "safe" ? 10 : 4;
      expect(serveTarget({ ...shared, serverHalf: "lower" }, BALANCING)).toEqual({
        lineMargin,
        targetPoint: { x, y },
      });
      expect(serveTarget({ ...shared, serverHalf: "upper" }, BALANCING)).toEqual({
        lineMargin,
        targetPoint: { x: -x, y: -y },
      });
    },
  );
});
