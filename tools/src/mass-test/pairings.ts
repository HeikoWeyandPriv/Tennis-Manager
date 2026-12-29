/**
 * Pairings of the mass test (docs/design/balancing.md, "Massentest"; issue #205).
 */
import {
  attributeNames,
  createEvenPlayer,
  createPlayer,
  createVariedPlayer,
  PLAYER_TEMPLATES,
  TEST_PLAYER_STRENGTHS,
  withAttribute,
} from "@tennis-manager/config";
import type { AttributeName, RandomSource, RankRange } from "@tennis-manager/config";
import type { Player, PlayerId } from "@tennis-manager/engine";

/** Part of the mass test that can also run alone. */
export type Section = "ranks" | "archetypes" | "attributes";
export const SECTIONS = ["ranks", "archetypes", "attributes"] as const satisfies readonly Section[];

/** Pass (Durchgang) of the ranks: all attributes equal, or with strengths and weaknesses. */
export type Pass = "even" | "varied";
export const PASSES = ["even", "varied"] as const satisfies readonly Pass[];

export type Archetype = Exclude<keyof typeof PLAYER_TEMPLATES, "neutral">;

type Players = { readonly [P in PlayerId]: Player };

type PairingSubject =
  | {
      readonly section: "ranks";
      readonly pass: Pass;
      /** Player A is the better one, or both come from the same range. */
      readonly ranges: { readonly [P in PlayerId]: RankRange };
    }
  | {
      readonly section: "archetypes";
      readonly archetypes: { readonly [P in PlayerId]: Archetype };
    }
  /** Player A has the higher value in this attribute. */
  | { readonly section: "attributes"; readonly attribute: AttributeName };

/** Two players, or how to create them anew for every match, and what they stand for. */
export type Pairing = PairingSubject & {
  readonly id: string;
  readonly createPlayers: (random: RandomSource) => Players;
};

/** Pairings that are common in reality; only these have a target (issue #43). */
export const COMMON_RANK_PAIRINGS: readonly (readonly [RankRange, RankRange])[] = [
  ["1-10", "11-50"],
  ["1-10", "51-100"],
  ["1-10", "101-200"],
  ["11-50", "51-100"],
  ["11-50", "101-200"],
  ["51-100", "101-200"],
  ["51-100", "201-300"],
  ["51-100", "301-500"],
  ["101-200", "201-300"],
  ["101-200", "301-500"],
  ["101-200", "501-1000"],
  ["201-300", "301-500"],
  ["201-300", "501-1000"],
  ["301-500", "501-1000"],
  ["301-500", "over1000"],
  ["501-1000", "over1000"],
];

/** The keys of the strengths, best range first. */
export const RANK_RANGES = Object.keys(TEST_PLAYER_STRENGTHS) as readonly RankRange[];

const ARCHETYPE_PAIRINGS: readonly (readonly [Archetype, Archetype])[] = [
  ["counterpuncher", "bigServer"],
  ["counterpuncher", "artist"],
  ["bigServer", "artist"],
];

/** The advantage in one attribute, measured with average professionals. */
export const ATTRIBUTE_ADVANTAGE = 15;
export const ATTRIBUTE_BASE_STRENGTH = 50;

function rankPairing(pass: Pass, playerA: RankRange, playerB: RankRange): Pairing {
  const strengthA = TEST_PLAYER_STRENGTHS[playerA];
  const strengthB = TEST_PLAYER_STRENGTHS[playerB];
  return {
    section: "ranks",
    id: `ranks.${pass}.${playerA}.${playerB}`,
    pass,
    ranges: { playerA, playerB },
    createPlayers: (random) =>
      pass === "even"
        ? { playerA: createEvenPlayer(strengthA), playerB: createEvenPlayer(strengthB) }
        : {
            playerA: createVariedPlayer(strengthA, random),
            playerB: createVariedPlayer(strengthB, random),
          },
  };
}

function archetypePairing(playerA: Archetype, playerB: Archetype): Pairing {
  const players = {
    playerA: createPlayer(PLAYER_TEMPLATES[playerA], "right"),
    playerB: createPlayer(PLAYER_TEMPLATES[playerB], "right"),
  };
  return {
    section: "archetypes",
    id: `archetypes.${playerA}.${playerB}`,
    archetypes: { playerA, playerB },
    createPlayers: () => players,
  };
}

function attributePairing(attribute: AttributeName): Pairing {
  const playerB = createEvenPlayer(ATTRIBUTE_BASE_STRENGTH);
  const playerA = withAttribute(playerB, attribute, ATTRIBUTE_BASE_STRENGTH + ATTRIBUTE_ADVANTAGE);
  return {
    section: "attributes",
    id: `attributes.${attribute}`,
    attribute,
    createPlayers: () => ({ playerA, playerB }),
  };
}

/** All pairings in a fixed order; their place decides the seeds of their matches. */
export const PAIRINGS: readonly Pairing[] = [
  ...PASSES.flatMap((pass) =>
    [
      ...COMMON_RANK_PAIRINGS,
      // Without them the serve and rally values of a range would only come from uneven matches.
      ...RANK_RANGES.map((range) => [range, range] as const),
    ].map(([playerA, playerB]) => rankPairing(pass, playerA, playerB)),
  ),
  ...ARCHETYPE_PAIRINGS.map(([playerA, playerB]) => archetypePairing(playerA, playerB)),
  ...attributeNames(createEvenPlayer(ATTRIBUTE_BASE_STRENGTH)).map(attributePairing),
];
