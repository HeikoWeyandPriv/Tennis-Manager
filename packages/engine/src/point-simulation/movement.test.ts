import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createTestPlayer } from "../player/test-player";
import { movementAfterShot, reactionTime, runningSpeed } from "./movement";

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
    recovery: { distanceFromCenter: 4, distanceFromNet: 110 },
    net: { distanceFromCenter: 6, distanceFromNet: 30 },
  },
};

const FAST_PLAYER = createTestPlayer({ physical: { quickness: 100 } });

describe("reactionTime", () => {
  it.each([
    [1, 0.4],
    [50.5, 0.3],
    [100, 0.2],
  ])("with game intelligence %s is %s s", (gameIntelligence, expected) => {
    const player = createTestPlayer({ innate: { gameIntelligence } });
    expect(reactionTime(player, BALANCING)).toBeCloseTo(expected, 10);
  });
});

describe("runningSpeed", () => {
  it.each([
    [1, 3],
    [50.5, 4],
    [100, 5],
  ])("with quickness %s is %s m/s", (quickness, expected) => {
    const player = createTestPlayer({ physical: { quickness } });
    expect(runningSpeed(player, BALANCING)).toBeCloseTo(expected, 10);
  });

  it.each([
    [160, 100, 5],
    [190, 100, 5],
    [191, 100, 4.98],
    [215, 100, 4.5],
    // The penalty is a share of the own speed, not of the highest one.
    [215, 1, 2.7],
  ])("with a height of %s cm and quickness %s is %s m/s", (height, quickness, expected) => {
    const player = createTestPlayer({ physical: { quickness }, innate: { height } });
    expect(runningSpeed(player, BALANCING)).toBeCloseTo(expected, 10);
  });
});

describe("movementAfterShot", () => {
  // 50 dm away from the recovery position (4, -110); the player runs 50 dm per second.
  const SITUATION = {
    player: FAST_PLAYER,
    courtHalf: "lower",
    position: { x: 34, y: -150 },
    ownShot: "rally",
    isNetAttack: false,
  } as const;

  it.each([
    ["during the follow-through", 0.3, { x: 34, y: -150 }],
    ["at the end of the follow-through", 0.5, { x: 34, y: -150 }],
    ["halfway", 1, { x: 19, y: -130 }],
    ["exactly on arrival", 1.5, { x: 4, y: -110 }],
    ["long after arrival", 5, { x: 4, y: -110 }],
  ])("stops when the opponent hits %s", (_name, timeUntilOpponentHits, expected) => {
    expect(movementAfterShot({ ...SITUATION, timeUntilOpponentHits }, BALANCING).to).toEqual(
      expected,
    );
  });

  it.each([0.3, 5])("stays at the recovery position if he hit from there (%s s)", (seconds) => {
    const position = { x: 4, y: -110 };
    expect(
      movementAfterShot({ ...SITUATION, position, timeUntilOpponentHits: seconds }, BALANCING),
    ).toEqual({ from: position, to: position, startTime: 0, endTime: 0 });
  });

  it.each([
    ["still running", 1, 1],
    ["already there", 5, 1.5],
  ])("tells when he runs if he is %s when the opponent hits", (_name, seconds, endTime) => {
    const movement = movementAfterShot({ ...SITUATION, timeUntilOpponentHits: seconds }, BALANCING);
    expect(movement.from).toEqual(SITUATION.position);
    expect(movement.startTime).toBe(0.5);
    expect(movement.endTime).toBeCloseTo(endTime, 10);
  });

  it.each([
    // 50 dm per second after the same follow-through as in a recovery.
    ["during the follow-through", 0.5, { x: 6, y: -120 }],
    ["on the way", 1.1, { x: 6, y: -90 }],
    ["long after arrival", 5, { x: 6, y: -30 }],
  ])("runs to the net position in a net attack: %s", (_name, seconds, expected) => {
    const position = { x: 6, y: -120 };
    const attack = { ...SITUATION, position, isNetAttack: true, timeUntilOpponentHits: seconds };
    expect(movementAfterShot(attack, BALANCING).to).toEqual(expected);
  });

  it("starts later after a serve", () => {
    // 1.3 s minus 0.8 s follow-through: halfway, like a rally shot after 1 s.
    expect(
      movementAfterShot({ ...SITUATION, ownShot: "serve", timeUntilOpponentHits: 1.3 }, BALANCING),
    ).toEqual({ from: SITUATION.position, to: { x: 19, y: -130 }, startTime: 0.8, endTime: 1.3 });
  });

  it.each([
    // 0.6 s of running: 27 of 50 dm at 4.5 m/s, 18 of 50 dm at 3 m/s.
    ["very tall", 215, 100, { x: 18, y: -128 }],
    ["slow", 180, 1, { x: 23, y: -136 }],
  ])("gets less far for a %s player", (_name, height, quickness, expected) => {
    const player = createTestPlayer({ physical: { quickness }, innate: { height } });
    expect(
      movementAfterShot({ ...SITUATION, player, timeUntilOpponentHits: 1.1 }, BALANCING).to,
    ).toEqual(expected);
  });

  it("gives whole decimeters within the run-off, mirrored on the other half", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: -78, max: 78 }),
        fc.integer({ min: -183, max: -1 }),
        fc.double({ min: 0, max: 4, noNaN: true }),
        fc.integer({ min: 1, max: 100 }),
        (x, y, timeUntilOpponentHits, quickness) => {
          const shared = {
            player: createTestPlayer({ physical: { quickness } }),
            ownShot: "rally",
            isNetAttack: false,
            timeUntilOpponentHits,
          } as const;
          const lower = movementAfterShot(
            { ...shared, courtHalf: "lower", position: { x, y } },
            BALANCING,
          ).to;
          const upper = movementAfterShot(
            { ...shared, courtHalf: "upper", position: { x: -x + 0, y: -y } },
            BALANCING,
          ).to;
          expect(Number.isInteger(lower.x) && Number.isInteger(lower.y)).toBe(true);
          expect(Math.abs(lower.x)).toBeLessThanOrEqual(78);
          expect(Math.abs(lower.y)).toBeLessThanOrEqual(183);
          expect(upper).toEqual({ x: -lower.x + 0, y: -lower.y });
        },
      ),
    );
  });
});
