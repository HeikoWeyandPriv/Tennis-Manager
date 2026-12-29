/**
 * Test players for the mass test (docs/design/balancing.md, "Testspieler"; issue #205): one
 * strength per range of the world ranking. The strengths are the yardstick of the balancing in
 * M5, so the engine is adjusted to them and not the other way round.
 */
import type { Player } from "@tennis-manager/engine";
import { createPlayer, PLAYER_TEMPLATES } from "./player-templates";

/** Attribute value of a test player by his place in the world ranking, best range first. */
export const TEST_PLAYER_STRENGTHS = {
  "1-10": 78,
  "11-50": 64,
  "51-100": 58,
  "101-200": 53,
  "201-300": 47,
  "301-500": 42,
  "501-1000": 32,
  over1000: 18,
} as const satisfies Readonly<Record<string, number>>;

/** Range of the world ranking a test player stands for. */
export type RankRange = keyof typeof TEST_PLAYER_STRENGTHS;

/** Attributes on the scale from 1 to 100; body height is not one of them. */
export type AttributeName =
  | keyof Player["technical"]
  | keyof Player["physical"]
  | keyof Player["mental"]
  | "gameIntelligence";

/**
 * Attributes that already change the course of a match. The others (stamina, regeneration,
 * mental strength, confidence) follow with M7 and then belong here as well (issue #221).
 */
export const EFFECTIVE_ATTRIBUTES = [
  "forehand",
  "backhand",
  "power",
  "topspin",
  "slice",
  "dropShot",
  "lob",
  "netPlay",
  "powerServe",
  "kickServe",
  "sliceServe",
  "quickness",
  "gameIntelligence",
] as const satisfies readonly AttributeName[];

/** How varied test players differ from the even ones. Rough estimates, not taken from data. */
export const TEST_PLAYER_VARIATION = {
  /** Highest distance of an effective attribute from the strength of the player. */
  maxDeviation: 15,
  leftHandedShare: 0.15,
  oneHandedBackhandShare: 0.15,
  /** Whole centimeters, equally likely within a group; everyone else has a usual height. */
  heights: {
    usual: { min: 180, max: 195 },
    short: { min: 175, max: 179, share: 0.05 },
    tall: { min: 196, max: 205, share: 0.1 },
  },
} as const;

/** Returns a copy of the player with one attribute changed. */
export function withAttribute(player: Player, name: AttributeName, value: number): Player {
  const change = { [name]: value };
  if (name in player.technical) {
    return { ...player, technical: { ...player.technical, ...change } };
  }
  if (name in player.physical) {
    return { ...player, physical: { ...player.physical, ...change } };
  }
  return name in player.mental
    ? { ...player, mental: { ...player.mental, ...change } }
    : { ...player, innate: { ...player.innate, ...change } };
}

/** All attributes on the scale from 1 to 100 of a player. */
export function attributeNames(player: Player): AttributeName[] {
  const { technical, physical, mental } = player;
  const names = [technical, physical, mental].flatMap((group) => Object.keys(group));
  // The keys of the groups are exactly the names in the type.
  return [...(names as AttributeName[]), "gameIntelligence"];
}

/** A player whose attributes all have the same value, built like the neutral test player. */
export function createEvenPlayer(strength: number): Player {
  const neutral = createPlayer(PLAYER_TEMPLATES.neutral, "right");
  return attributeNames(neutral).reduce(
    (player, name) => withAttribute(player, name, strength),
    neutral,
  );
}

/** A draw from 0 (included) to 1 (excluded); the caller decides the seed. */
export type RandomSource = () => number;

function integerBetween(random: RandomSource, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}

function drawHeight(random: RandomSource): number {
  const { usual, short, tall } = TEST_PLAYER_VARIATION.heights;
  const draw = random();
  const { min, max } = draw < short.share ? short : draw < short.share + tall.share ? tall : usual;
  return integerBetween(random, min, max);
}

/** Deviations that add up to 0, so that the average of the attributes stays the same. */
function drawDeviations(random: RandomSource, count: number): number[] {
  const { maxDeviation } = TEST_PLAYER_VARIATION;
  const deviations = Array.from({ length: count }, () =>
    integerBetween(random, -maxDeviation, maxDeviation),
  );
  let sum = deviations.reduce((total, deviation) => total + deviation, 0);
  while (sum !== 0) {
    const index = integerBetween(random, 0, count - 1);
    const changed = (deviations[index] ?? 0) - Math.sign(sum);
    if (Math.abs(changed) <= maxDeviation) {
      deviations[index] = changed;
      sum -= Math.sign(sum);
    }
  }
  return deviations;
}

/**
 * A player with strengths and weaknesses on the same level as the even player: the average of
 * the effective attributes is the same, the others keep the strength. Body and hands vary too.
 */
export function createVariedPlayer(strength: number, random: RandomSource): Player {
  const deviations = drawDeviations(random, EFFECTIVE_ATTRIBUTES.length);
  const player = EFFECTIVE_ATTRIBUTES.reduce(
    (current, name, index) => withAttribute(current, name, strength + (deviations[index] ?? 0)),
    createEvenPlayer(strength),
  );
  const { leftHandedShare, oneHandedBackhandShare } = TEST_PLAYER_VARIATION;
  return {
    ...player,
    innate: {
      ...player.innate,
      handedness: random() < leftHandedShare ? "left" : "right",
      backhandType: random() < oneHandedBackhandShare ? "oneHanded" : "twoHanded",
      height: drawHeight(random),
    },
  };
}
