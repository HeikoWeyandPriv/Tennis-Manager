import { describe, expect, it } from "vitest";
import type { Player } from "@tennis-manager/engine";
import { createPlayer, PLAYER_TEMPLATES } from "./player-templates";
import {
  attributeNames,
  createEvenPlayer,
  createVariedPlayer,
  EFFECTIVE_ATTRIBUTES,
  TEST_PLAYER_STRENGTHS,
  TEST_PLAYER_VARIATION,
  withAttribute,
} from "./test-players";
import type { AttributeName } from "./test-players";

const STRENGTHS = Object.values(TEST_PLAYER_STRENGTHS);
const NEUTRAL = createPlayer(PLAYER_TEMPLATES.neutral, "right");

/** Simple reproducible source (Lehmer generator); the real one belongs to the caller. */
function testRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

function valueOf(player: Player, name: AttributeName): number {
  const all: Record<string, unknown> = {
    ...player.technical,
    ...player.physical,
    ...player.mental,
    ...player.innate,
  };
  return Number(all[name]);
}

function variedPlayers(strength: number, count: number): Player[] {
  const random = testRandom(4711);
  return Array.from({ length: count }, () => createVariedPlayer(strength, random));
}

describe("strengths by rank", () => {
  it("fall with the rank and fit the scale of the attributes", () => {
    expect(STRENGTHS).toHaveLength(8);
    expect(STRENGTHS).toEqual([...STRENGTHS].sort((a, b) => b - a));
    // Rank 200 is the average professional with 50, rank 1000 about 20 to 30 (issue #43).
    const { "101-200": above200, "201-300": below200 } = TEST_PLAYER_STRENGTHS;
    expect((above200 + below200) / 2).toBe(50);
    const { "501-1000": above1000, over1000 } = TEST_PLAYER_STRENGTHS;
    expect((above1000 + over1000) / 2).toBe(25);
  });

  it("leave room for the variation", () => {
    for (const strength of STRENGTHS) {
      expect(strength - TEST_PLAYER_VARIATION.maxDeviation).toBeGreaterThanOrEqual(1);
      expect(strength + TEST_PLAYER_VARIATION.maxDeviation).toBeLessThanOrEqual(100);
    }
  });
});

describe("withAttribute", () => {
  it("changes only the named attribute", () => {
    const names = attributeNames(NEUTRAL);
    expect(names).toHaveLength(17);
    for (const name of names) {
      const changed = withAttribute(NEUTRAL, name, 65);
      for (const other of names) {
        expect(valueOf(changed, other)).toBe(other === name ? 65 : 50);
      }
      expect(withAttribute(changed, name, 50)).toEqual(NEUTRAL);
    }
  });
});

describe("createEvenPlayer", () => {
  it("has the strength in every attribute and the body of the neutral test player", () => {
    const player = createEvenPlayer(42);
    expect(new Set(attributeNames(player).map((name) => valueOf(player, name)))).toEqual(
      new Set([42]),
    );
    expect(player.innate).toEqual({ ...NEUTRAL.innate, gameIntelligence: 42 });
    expect(createEvenPlayer(50)).toEqual(NEUTRAL);
  });
});

describe("createVariedPlayer", () => {
  it.each(STRENGTHS)("keeps the level %i, but not every attribute", (strength) => {
    for (const player of variedPlayers(strength, 200)) {
      const values = EFFECTIVE_ATTRIBUTES.map((name) => valueOf(player, name));
      expect(values.reduce((sum, value) => sum + value, 0)).toBe(strength * values.length);
      expect(new Set(values).size).toBeGreaterThan(1);
      for (const value of values) {
        expect(Number.isInteger(value)).toBe(true);
        expect(Math.abs(value - strength)).toBeLessThanOrEqual(15);
      }
    }
  });

  it("leaves the attributes without effect at the strength", () => {
    const effective: readonly string[] = EFFECTIVE_ATTRIBUTES;
    const others = attributeNames(NEUTRAL).filter((name) => !effective.includes(name));
    expect(others).toEqual(["stamina", "regeneration", "mentalStrength", "confidence"]);
    for (const player of variedPlayers(47, 50)) {
      expect(others.map((name) => valueOf(player, name))).toEqual([47, 47, 47, 47]);
    }
  });

  it("uses the whole range of deviations", () => {
    const values = variedPlayers(50, 500).map((player) => player.technical.forehand);
    expect(Math.min(...values)).toBe(35);
    expect(Math.max(...values)).toBe(65);
  });

  it("mixes height, playing hand and backhand roughly like professionals", () => {
    const players = variedPlayers(50, 4000);
    const share = (matches: (innate: Player["innate"]) => boolean): number =>
      players.filter(({ innate }) => matches(innate)).length / players.length;
    const expectShare = (matches: (innate: Player["innate"]) => boolean, expected: number) => {
      // More than three times what chance explains for 4000 players.
      expect(Math.abs(share(matches) - expected)).toBeLessThan(0.02);
    };
    expectShare(({ handedness }) => handedness === "left", 0.15);
    expectShare(({ backhandType }) => backhandType === "oneHanded", 0.15);
    expectShare(({ height }) => height < 180, 0.05);
    expectShare(({ height }) => height > 195, 0.1);
    // The usual heights are spread evenly, so both halves are equally common.
    expectShare(({ height }) => height >= 180 && height <= 187, 0.425);
    expectShare(({ height }) => height >= 188 && height <= 195, 0.425);
    const heights = players.map(({ innate }) => innate.height);
    expect(Math.min(...heights)).toBe(175);
    expect(Math.max(...heights)).toBe(205);
    expect(heights.every(Number.isInteger)).toBe(true);
  });

  it("returns the same player for the same draws", () => {
    expect(createVariedPlayer(58, testRandom(9))).toEqual(createVariedPlayer(58, testRandom(9)));
  });
});
