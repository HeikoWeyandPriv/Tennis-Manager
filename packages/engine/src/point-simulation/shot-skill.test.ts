import { describe, expect, it } from "vitest";
import { createTestPlayer } from "../player/test-player";
import { rallySkill, serveSkill } from "./shot-skill";

// Own test values, independent of `config/` (ADR 0008).
const BALANCING = {
  skill: { sideWeight: 0.6, backhandTypeBonus: 4 },
  tallPlayer: { fromHeightCm: 190, runningSpeedLossPerCm: 0.004, serveSkillBonusPerCm: 0.5 },
};

const TECHNICAL = {
  forehand: 80,
  backhand: 60,
  power: 70,
  topspin: 50,
  slice: 40,
  dropShot: 30,
  lob: 20,
  netPlay: 10,
  powerServe: 90,
  kickServe: 60,
  sliceServe: 70,
};

describe("rallySkill", () => {
  it.each([
    // 0.6 × side + 0.4 × shot type
    ["forehand", "oneHanded", "power", 76],
    ["forehand", "twoHanded", "power", 76],
    ["forehand", "oneHanded", "topspin", 68],
    ["forehand", "oneHanded", "slice", 64],
    ["forehand", "oneHanded", "dropShot", 60],
    ["forehand", "oneHanded", "lob", 56],
    // The bonus of 4 depends on the backhand type.
    ["backhand", "oneHanded", "power", 64],
    ["backhand", "oneHanded", "topspin", 56],
    ["backhand", "oneHanded", "slice", 52 + 4],
    ["backhand", "oneHanded", "dropShot", 48 + 4],
    ["backhand", "oneHanded", "lob", 44],
    ["backhand", "twoHanded", "power", 64 + 4],
    ["backhand", "twoHanded", "topspin", 56 + 4],
    ["backhand", "twoHanded", "slice", 52],
    ["backhand", "twoHanded", "dropShot", 48],
    ["backhand", "twoHanded", "lob", 44],
    // Only the attribute for the net play, without side and bonus.
    ["forehand", "oneHanded", "volley", 10],
    ["backhand", "oneHanded", "volley", 10],
    ["backhand", "twoHanded", "volley", 10],
    ["forehand", "oneHanded", "smash", 10],
    ["backhand", "oneHanded", "smash", 10],
    ["backhand", "twoHanded", "smash", 10],
  ] as const)("%s, %s backhand, %s: %s", (side, backhandType, shotType, expected) => {
    const player = createTestPlayer({ technical: TECHNICAL, innate: { backhandType } });
    expect(rallySkill(player, side, shotType, BALANCING)).toBeCloseTo(expected, 10);
  });

  it.each([
    [95, 99],
    [96, 100],
    [98, 100],
  ])("with %s in both attributes the bonus leads to %s, at most 100", (value, expected) => {
    const player = createTestPlayer({ technical: { backhand: value, topspin: value } });
    expect(rallySkill(player, "backhand", "topspin", BALANCING)).toBeCloseTo(expected, 10);
  });
});

describe("serveSkill", () => {
  it.each([
    ["power", 90],
    ["kick", 60],
    ["slice", 70],
  ] as const)("%s uses its own attribute", (serveType, expected) => {
    const player = createTestPlayer({ technical: TECHNICAL });
    expect(serveSkill(player, serveType, BALANCING)).toBe(expected);
  });

  it.each([
    [160, 100],
    [190, 100],
    [191, 100.5],
    // The bonus may exceed 100 (issue #163).
    [215, 112.5],
  ])("with %s cm and an attribute of 100 is %s", (height, expected) => {
    const player = createTestPlayer({ technical: { kickServe: 100 }, innate: { height } });
    expect(serveSkill(player, "kick", BALANCING)).toBeCloseTo(expected, 10);
  });
});
