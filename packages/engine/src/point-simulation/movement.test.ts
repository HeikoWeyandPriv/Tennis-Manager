import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Player } from "../player/player";
import { positionAfterRecovery, reactionTime, runningSpeed } from "./movement";

// Own test values, independent of `config/` (ADR 0008).
const BALANCING = {
  movement: {
    runningSpeed: { atLowest: 3, atHighest: 5 },
    reactionTime: { atLowest: 0.4, atHighest: 0.2 },
    followThrough: { rally: 0.5, serve: 0.8 },
  },
  tallPlayer: { fromHeightCm: 190, runningSpeedLossPerCm: 0.004, serveSkillBonusPerCm: 0.5 },
  positions: {
    server: { distanceFromCenter: 5, distanceFromNet: 119 },
    receiver: { distanceFromCenter: 28, distanceFromNet: 130 },
    recovery: { distanceFromCenter: 0, distanceFromNet: 119 },
  },
};

function playerWith(values: {
  quickness?: number;
  height?: number;
  gameIntelligence?: number;
}): Player {
  return {
    technical: {
      forehand: 50,
      backhand: 50,
      power: 50,
      topspin: 50,
      slice: 50,
      dropShot: 50,
      lob: 50,
      netPlay: 50,
      powerServe: 50,
      kickServe: 50,
      sliceServe: 50,
    },
    physical: { stamina: 50, quickness: values.quickness ?? 100, regeneration: 50 },
    innate: {
      handedness: "right",
      height: values.height ?? 180,
      backhandType: "twoHanded",
      gameIntelligence: values.gameIntelligence ?? 100,
    },
    mental: { mentalStrength: 50, confidence: 50 },
  };
}

describe("reactionTime", () => {
  it.each([
    [1, 0.4],
    [50.5, 0.3],
    [100, 0.2],
  ])("with game intelligence %s is %s s", (gameIntelligence, expected) => {
    expect(reactionTime(playerWith({ gameIntelligence }), BALANCING)).toBeCloseTo(expected, 10);
  });
});

describe("runningSpeed", () => {
  it.each([
    [1, 3],
    [50.5, 4],
    [100, 5],
  ])("with quickness %s is %s m/s", (quickness, expected) => {
    expect(runningSpeed(playerWith({ quickness }), BALANCING)).toBeCloseTo(expected, 10);
  });

  it.each([
    [160, 5],
    [190, 5],
    [191, 4.98],
    [215, 4.5],
  ])("with a height of %s cm is %s m/s", (height, expected) => {
    expect(runningSpeed(playerWith({ height }), BALANCING)).toBeCloseTo(expected, 10);
  });
});

describe("positionAfterRecovery", () => {
  // 50 dm away from the recovery position (0, -119); the player runs 50 dm per second.
  const SITUATION = {
    player: playerWith({}),
    courtHalf: "lower",
    position: { x: 30, y: -159 },
    ownShot: "rally",
  } as const;

  it.each([
    ["during the follow-through", 0.3, { x: 30, y: -159 }],
    ["at the end of the follow-through", 0.5, { x: 30, y: -159 }],
    ["halfway", 1, { x: 15, y: -139 }],
    ["exactly on arrival", 1.5, { x: 0, y: -119 }],
    ["long after arrival", 5, { x: 0, y: -119 }],
  ])("stops when the opponent hits %s", (_name, timeUntilOpponentHits, expected) => {
    expect(positionAfterRecovery({ ...SITUATION, timeUntilOpponentHits }, BALANCING)).toEqual(
      expected,
    );
  });

  it("starts later after a serve", () => {
    // 1.3 s minus 0.8 s follow-through: halfway, like a rally shot after 1 s.
    expect(
      positionAfterRecovery(
        { ...SITUATION, ownShot: "serve", timeUntilOpponentHits: 1.3 },
        BALANCING,
      ),
    ).toEqual({ x: 15, y: -139 });
  });

  it("is slower for a very tall player", () => {
    // 215 cm: 4.5 m/s, so 22.5 dm of 50 in half a second.
    expect(
      positionAfterRecovery(
        { ...SITUATION, player: playerWith({ height: 215 }), timeUntilOpponentHits: 1 },
        BALANCING,
      ),
    ).toEqual({ x: 17, y: -141 });
  });

  it("gives whole decimeters within the run-off, mirrored on the other half", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -78, max: 78 }),
        fc.integer({ min: -183, max: -1 }),
        fc.double({ min: 0, max: 4, noNaN: true }),
        fc.integer({ min: 1, max: 100 }),
        (x, y, timeUntilOpponentHits, quickness) => {
          const shared = {
            player: playerWith({ quickness }),
            ownShot: "rally",
            timeUntilOpponentHits,
          } as const;
          const lower = positionAfterRecovery(
            { ...shared, courtHalf: "lower", position: { x, y } },
            BALANCING,
          );
          const upper = positionAfterRecovery(
            { ...shared, courtHalf: "upper", position: { x: -x + 0, y: -y } },
            BALANCING,
          );
          expect(Number.isInteger(lower.x) && Number.isInteger(lower.y)).toBe(true);
          expect(Math.abs(lower.x)).toBeLessThanOrEqual(78);
          expect(Math.abs(lower.y)).toBeLessThanOrEqual(183);
          expect(upper).toEqual({ x: -lower.x + 0, y: -lower.y });
        },
      ),
    );
  });
});
