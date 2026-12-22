/**
 * Player templates: the three archetypes and the neutral test player (issue #110).
 * Values: docs/design/balancing.md ("Archetypen im MVP"); profiles: docs/design/05-attribute.md.
 */
import type { Handedness, Player } from "@tennis-manager/engine";

/** A player without handedness: that is never part of a template, the caller decides it. */
export type PlayerTemplate = Omit<Player, "innate"> & {
  readonly innate: Omit<Player["innate"], "handedness">;
};

export const PLAYER_TEMPLATES = {
  counterpuncher: {
    technical: {
      forehand: 60,
      backhand: 75,
      power: 45,
      topspin: 75,
      slice: 55,
      dropShot: 40,
      lob: 60,
      netPlay: 35,
      powerServe: 40,
      kickServe: 55,
      sliceServe: 50,
    },
    physical: { stamina: 85, quickness: 80, regeneration: 70 },
    innate: { height: 180, backhandType: "twoHanded", gameIntelligence: 75 },
    mental: { mentalStrength: 50, confidence: 50 },
  },
  bigServer: {
    technical: {
      forehand: 65,
      backhand: 45,
      power: 75,
      topspin: 50,
      slice: 45,
      dropShot: 35,
      lob: 35,
      netPlay: 60,
      powerServe: 85,
      kickServe: 75,
      sliceServe: 70,
    },
    physical: { stamina: 50, quickness: 40, regeneration: 50 },
    innate: { height: 203, backhandType: "twoHanded", gameIntelligence: 45 },
    mental: { mentalStrength: 50, confidence: 50 },
  },
  artist: {
    technical: {
      forehand: 65,
      backhand: 60,
      power: 45,
      topspin: 50,
      slice: 80,
      dropShot: 80,
      lob: 65,
      netPlay: 80,
      powerServe: 55,
      kickServe: 55,
      sliceServe: 70,
    },
    physical: { stamina: 50, quickness: 60, regeneration: 50 },
    innate: { height: 183, backhandType: "oneHanded", gameIntelligence: 70 },
    mental: { mentalStrength: 50, confidence: 50 },
  },
  /** Average professional for tools and tests; not selectable in the game. */
  neutral: {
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
    innate: { height: 185, backhandType: "twoHanded", gameIntelligence: 50 },
    mental: { mentalStrength: 50, confidence: 50 },
  },
} as const satisfies Readonly<Record<string, PlayerTemplate>>;

/** Completes a template to a player for the engine. */
export function createPlayer(template: PlayerTemplate, handedness: Handedness): Player {
  return { ...template, innate: { ...template.innate, handedness } };
}
