import { describe, expect, it } from "vitest";
import { createPlayer, PLAYER_TEMPLATES } from "./player-templates";

const TEMPLATES = Object.entries(PLAYER_TEMPLATES);

describe("player templates", () => {
  it("are the three archetypes and the neutral test player", () => {
    expect(Object.keys(PLAYER_TEMPLATES)).toEqual([
      "counterpuncher",
      "bigServer",
      "artist",
      "neutral",
    ]);
  });

  // The engine rejects anything else (docs/design/05-attribute.md). The limits are repeated
  // from `packages/engine/src/player/player.ts`: this package imports only types (ADR 0013).
  it.each(TEMPLATES)("%s has valid values", (_name, template) => {
    const { height, gameIntelligence } = template.innate;
    const attributes = [
      ...Object.values(template.technical),
      ...Object.values(template.physical),
      ...Object.values(template.mental),
      gameIntelligence,
    ];
    expect(attributes).toHaveLength(17);
    for (const value of attributes) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(100);
    }
    expect(Number.isInteger(height)).toBe(true);
    expect(height).toBeGreaterThanOrEqual(160);
    expect(height).toBeLessThanOrEqual(215);
  });

  it.each(TEMPLATES)("%s does not decide the handedness", (_name, template) => {
    expect(template.innate).not.toHaveProperty("handedness");
  });

  it("neutral has 50 in every attribute", () => {
    const { technical, physical, mental, innate } = PLAYER_TEMPLATES.neutral;
    const values = [technical, physical, mental].flatMap((group) => Object.values(group));
    expect(new Set([...values, innate.gameIntelligence])).toEqual(new Set([50]));
  });
});

describe("createPlayer", () => {
  it.each(["left", "right"] as const)("adds the handedness %s and keeps the rest", (handedness) => {
    for (const [, template] of TEMPLATES) {
      const player = createPlayer(template, handedness);
      expect(player.innate.handedness).toBe(handedness);
      expect(player).toEqual({ ...template, innate: { ...template.innate, handedness } });
    }
  });
});
