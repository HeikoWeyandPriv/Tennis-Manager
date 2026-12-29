import { describe, expect, it } from "vitest";
import { createPlayer, PLAYER_TEMPLATES } from "@tennis-manager/config";
import type { Player } from "@tennis-manager/engine";
import { PAIRINGS } from "./pairings.ts";
import type { Pairing } from "./pairings.ts";
import { randomSource } from "./random.ts";

const inSection = (section: Pairing["section"]): Pairing[] =>
  PAIRINGS.filter((pairing) => pairing.section === section);
const byId = (id: string): Pairing => PAIRINGS.find((pairing) => pairing.id === id)!;
const attributesOf = ({ technical, physical, mental, innate }: Player): number[] => [
  ...[technical, physical, mental].flatMap((group) => Object.values(group)),
  innate.gameIntelligence,
];

describe("pairings", () => {
  it("are the ranks in two passes, the archetypes and every attribute", () => {
    // 16 common pairings and 8 within a range.
    expect(inSection("ranks")).toHaveLength(2 * 24);
    expect(inSection("archetypes")).toHaveLength(3);
    expect(inSection("attributes")).toHaveLength(17);
    expect(new Set(PAIRINGS.map(({ id }) => id)).size).toBe(PAIRINGS.length);
  });

  it("the first pass plays with even players of the strength of their rank", () => {
    const { playerA, playerB } = byId("ranks.even.1-10.11-50").createPlayers(randomSource(1));
    expect(new Set(attributesOf(playerA))).toEqual(new Set([78]));
    expect(new Set(attributesOf(playerB))).toEqual(new Set([64]));
    expect(playerA.innate).toMatchObject({ height: 185, handedness: "right" });
  });

  it("the second pass creates two different new players for every match", () => {
    const pairing = byId("ranks.varied.201-300.201-300");
    const first = pairing.createPlayers(randomSource(1));
    expect(first.playerA).not.toEqual(first.playerB);
    expect(pairing.createPlayers(randomSource(2))).not.toEqual(first);
    expect(pairing.createPlayers(randomSource(1))).toEqual(first);
  });

  it("the archetypes meet each other once", () => {
    const names = inSection("archetypes").map(({ id }) => id);
    expect(names).toEqual([
      "archetypes.counterpuncher.bigServer",
      "archetypes.counterpuncher.artist",
      "archetypes.bigServer.artist",
    ]);
    expect(byId("archetypes.bigServer.artist").createPlayers(randomSource(1))).toEqual({
      playerA: createPlayer(PLAYER_TEMPLATES.bigServer, "right"),
      playerB: createPlayer(PLAYER_TEMPLATES.artist, "right"),
    });
  });

  it("an attribute pairing differs by 15 in this attribute only", () => {
    for (const pairing of inSection("attributes")) {
      const { playerA, playerB } = pairing.createPlayers(randomSource(1));
      const differences = attributesOf(playerA).map(
        (value, index) => value - (attributesOf(playerB)[index] ?? 0),
      );
      expect(differences.filter((difference) => difference !== 0)).toEqual([15]);
      expect(new Set(attributesOf(playerB))).toEqual(new Set([50]));
    }
  });
});
