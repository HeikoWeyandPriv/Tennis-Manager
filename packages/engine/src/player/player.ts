/**
 * Player (Spieler): plain attribute values, without archetype and name.
 * See docs/design/05-attribute.md ("Spieler in der Match-Konfiguration") and ADR 0015.
 */

// The lists are the single source: types and validation are derived from them, so an
// attribute cannot be added to one and forgotten in the other. Only `copyPlayer` names them
// again; the compiler reports an attribute missing there.
const TECHNICAL_ATTRIBUTES = [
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
] as const;
const PHYSICAL_ATTRIBUTES = ["stamina", "quickness", "regeneration"] as const;
const MENTAL_ATTRIBUTES = ["mentalStrength", "confidence"] as const;
const HANDEDNESS_VALUES = ["left", "right"] as const;
const BACKHAND_TYPES = ["oneHanded", "twoHanded"] as const;

/** Playing hand; decides on which side forehand and backhand lie. */
export type Handedness = (typeof HANDEDNESS_VALUES)[number];

/** One-handed or two-handed backhand. */
export type BackhandType = (typeof BACKHAND_TYPES)[number];

/** All attributes of a player, grouped by how they change (docs/design/05-attribute.md). */
export type Player = {
  /** Integers from 1 to 100; 50 is the average professional. */
  readonly technical: { readonly [A in (typeof TECHNICAL_ATTRIBUTES)[number]]: number };
  /** Integers from 1 to 100. */
  readonly physical: { readonly [A in (typeof PHYSICAL_ATTRIBUTES)[number]]: number };
  readonly innate: {
    readonly handedness: Handedness;
    /** Body height in whole centimeters, 160 to 215. */
    readonly height: number;
    readonly backhandType: BackhandType;
    /** Integer from 1 to 100. */
    readonly gameIntelligence: number;
  };
  /** Integers from 1 to 100. */
  readonly mental: { readonly [A in (typeof MENTAL_ATTRIBUTES)[number]]: number };
};

// Limits of valid input, decided in the design and not balanced
// (docs/design/05-attribute.md; docs/architecture/code-conventions.md, §4).
export const MIN_ATTRIBUTE = 1;
export const MAX_ATTRIBUTE = 100;
const MIN_HEIGHT = 160;
const MAX_HEIGHT = 215;

/** Centimeters by which a player exceeds `heightCm`; 0 if he is not taller. */
export function centimetersAbove(player: Player, heightCm: number): number {
  return Math.max(0, player.innate.height - heightCm);
}

function fail(name: string, value: unknown, expected: string): never {
  // Quotes tell the string "50" from the number 50.
  const shown = typeof value === "string" ? `"${value}"` : String(value);
  throw new Error(`Invalid player: ${name} is ${shown}, expected ${expected}.`);
}

function assertIntegerInRange(name: string, value: unknown, min: number, max: number): void {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    fail(name, value, `an integer from ${String(min)} to ${String(max)}`);
  }
}

function assertOneOf(name: string, value: unknown, allowed: readonly string[]): void {
  if (typeof value !== "string" || !allowed.includes(value)) {
    fail(name, value, allowed.map((entry) => `"${entry}"`).join(" or "));
  }
}

function readGroup(player: object, group: keyof Player): object {
  const value: unknown = Reflect.get(player, group);
  if (typeof value !== "object" || value === null) {
    return fail(group, value, "an object with attributes");
  }
  return value;
}

function assertAttributes(player: object, group: keyof Player, names: readonly string[]): void {
  const attributes = readGroup(player, group);
  for (const name of names) {
    const value: unknown = Reflect.get(attributes, name);
    assertIntegerInRange(`${group}.${name}`, value, MIN_ATTRIBUTE, MAX_ATTRIBUTE);
  }
}

/**
 * Throws unless every attribute is present and valid; nothing is corrected silently.
 * Takes `unknown` because the configuration may come from JSON.
 */
export function assertValidPlayer(player: unknown): void {
  if (typeof player !== "object" || player === null) {
    throw new Error(`Invalid player ${String(player)}: expected an object with attribute groups.`);
  }
  assertAttributes(player, "technical", TECHNICAL_ATTRIBUTES);
  assertAttributes(player, "physical", PHYSICAL_ATTRIBUTES);
  assertAttributes(player, "innate", ["gameIntelligence"]);
  assertAttributes(player, "mental", MENTAL_ATTRIBUTES);

  const innate = readGroup(player, "innate");
  const field = (name: keyof Player["innate"]): unknown => Reflect.get(innate, name);
  assertOneOf("innate.handedness", field("handedness"), HANDEDNESS_VALUES);
  assertIntegerInRange("innate.height", field("height"), MIN_HEIGHT, MAX_HEIGHT);
  assertOneOf("innate.backhandType", field("backhandType"), BACKHAND_TYPES);
}

/**
 * Copies a player with the known attributes only, so that additional fields of the caller,
 * e.g. a name, never get into the match state (docs/design/05-attribute.md).
 */
export function copyPlayer({ technical, physical, innate, mental }: Player): Player {
  return {
    technical: {
      forehand: technical.forehand,
      backhand: technical.backhand,
      power: technical.power,
      topspin: technical.topspin,
      slice: technical.slice,
      dropShot: technical.dropShot,
      lob: technical.lob,
      netPlay: technical.netPlay,
      powerServe: technical.powerServe,
      kickServe: technical.kickServe,
      sliceServe: technical.sliceServe,
    },
    physical: {
      stamina: physical.stamina,
      quickness: physical.quickness,
      regeneration: physical.regeneration,
    },
    innate: {
      handedness: innate.handedness,
      height: innate.height,
      backhandType: innate.backhandType,
      gameIntelligence: innate.gameIntelligence,
    },
    mental: { mentalStrength: mental.mentalStrength, confidence: mental.confidence },
  };
}
