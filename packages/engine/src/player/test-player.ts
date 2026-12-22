/**
 * Player for the tests of the engine; not exported from the package (issue #164).
 * Tests set only the attributes they are about.
 */
import type { Player } from "./player";

type Overrides = { readonly [G in keyof Player]?: Partial<Player[G]> };

const AVERAGE_PLAYER: Player = {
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
  innate: { handedness: "right", height: 180, backhandType: "twoHanded", gameIntelligence: 50 },
  mental: { mentalStrength: 50, confidence: 50 },
};

/** Right-handed player of 180 cm with 50 in every attribute, changed by `overrides`. */
export function createTestPlayer(overrides: Overrides = {}): Player {
  return {
    technical: { ...AVERAGE_PLAYER.technical, ...overrides.technical },
    physical: { ...AVERAGE_PLAYER.physical, ...overrides.physical },
    innate: { ...AVERAGE_PLAYER.innate, ...overrides.innate },
    mental: { ...AVERAGE_PLAYER.mental, ...overrides.mental },
  };
}
