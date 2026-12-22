import { describe, expect, it } from "vitest";
import { assertValidPlayer, type Player } from "./player";

const PLAYER: Player = {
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
  physical: { stamina: 50, quickness: 50, regeneration: 50 },
  innate: { handedness: "right", height: 185, backhandType: "twoHanded", gameIntelligence: 50 },
  mental: { mentalStrength: 50, confidence: 50 },
};

/** The valid player with one field replaced; `undefined` removes the field. */
function playerWith(group: keyof Player, name: string, value: unknown): unknown {
  const attributes: Record<string, unknown> = { ...PLAYER[group], [name]: value };
  if (value === undefined) {
    delete attributes[name];
  }
  return { ...PLAYER, [group]: attributes };
}

// Written out on purpose: the list must match docs/design/05-attribute.md.
const SCALE_ATTRIBUTES: readonly (readonly [keyof Player, string])[] = [
  ["technical", "forehand"],
  ["technical", "backhand"],
  ["technical", "power"],
  ["technical", "topspin"],
  ["technical", "slice"],
  ["technical", "dropShot"],
  ["technical", "lob"],
  ["technical", "netPlay"],
  ["technical", "powerServe"],
  ["technical", "kickServe"],
  ["technical", "sliceServe"],
  ["physical", "stamina"],
  ["physical", "quickness"],
  ["physical", "regeneration"],
  ["innate", "gameIntelligence"],
  ["mental", "mentalStrength"],
  ["mental", "confidence"],
];

describe("assertValidPlayer", () => {
  it("accepts a complete player, also after a JSON round trip", () => {
    expect(() => assertValidPlayer(PLAYER)).not.toThrow();
    expect(() => assertValidPlayer(JSON.parse(JSON.stringify(PLAYER)))).not.toThrow();
  });

  describe.each(SCALE_ATTRIBUTES)("%s.%s", (group, name) => {
    it.each([1, 100])("accepts the limit %s", (value) => {
      expect(() => assertValidPlayer(playerWith(group, name, value))).not.toThrow();
    });

    it.each([undefined, null, 0, 101, 50.5, Number.NaN, "50"])("rejects %s", (value) => {
      const shown = typeof value === "string" ? `"${value}"` : String(value);
      expect(() => assertValidPlayer(playerWith(group, name, value))).toThrow(
        `Invalid player: ${group}.${name} is ${shown}, expected an integer from 1 to 100.`,
      );
    });
  });

  it.each([160, 215])("accepts the height limit %s", (height) => {
    expect(() => assertValidPlayer(playerWith("innate", "height", height))).not.toThrow();
  });

  it.each([undefined, 159, 216, 185.5, "185"])("rejects the height %s", (height) => {
    expect(() => assertValidPlayer(playerWith("innate", "height", height))).toThrow(
      /^Invalid player: innate\.height is .+, expected an integer from 160 to 215\.$/,
    );
  });

  it.each(["left", "right"])("accepts the handedness %s", (handedness) => {
    expect(() => assertValidPlayer(playerWith("innate", "handedness", handedness))).not.toThrow();
  });

  it.each([undefined, "both", 1])("rejects the handedness %s", (handedness) => {
    expect(() => assertValidPlayer(playerWith("innate", "handedness", handedness))).toThrow(
      /^Invalid player: innate\.handedness is .+, expected "left" or "right"\.$/,
    );
  });

  it.each(["oneHanded", "twoHanded"])("accepts the backhand type %s", (backhandType) => {
    expect(() =>
      assertValidPlayer(playerWith("innate", "backhandType", backhandType)),
    ).not.toThrow();
  });

  it.each([undefined, "threeHanded"])("rejects the backhand type %s", (backhandType) => {
    expect(() => assertValidPlayer(playerWith("innate", "backhandType", backhandType))).toThrow(
      /^Invalid player: innate\.backhandType is .+, expected "oneHanded" or "twoHanded"\.$/,
    );
  });

  it.each(["technical", "physical", "innate", "mental"])("rejects a missing group %s", (group) => {
    expect(() => assertValidPlayer({ ...PLAYER, [group]: undefined })).toThrow(
      `Invalid player: ${group} is undefined, expected an object with attributes.`,
    );
  });

  it.each([undefined, null, 5])("rejects %s instead of a player", (player) => {
    expect(() => assertValidPlayer(player)).toThrow(`Invalid player ${String(player)}`);
  });
});
