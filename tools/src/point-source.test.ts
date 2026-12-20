import { describe, expect, it } from "vitest";
import { createPointSource, DEFAULT_SERVER_WIN_PROBABILITY } from "./point-source.ts";

function serverWins(seed: number, probability: number, draws: number): number {
  const source = createPointSource(seed, probability);
  let wins = 0;
  for (let index = 0; index < draws; index += 1) {
    if (source.next("playerA") === "playerA") {
      wins += 1;
    }
  }
  return wins;
}

describe("test point source", () => {
  it("uses 65 % as default", () => {
    expect(DEFAULT_SERVER_WIN_PROBABILITY).toBe(0.65);
  });

  it("lets the server win about as often as given", () => {
    expect(serverWins(7, 0.65, 20_000) / 20_000).toBeCloseTo(0.65, 1);
    expect(serverWins(7, 0.3, 20_000) / 20_000).toBeCloseTo(0.3, 1);
  });

  it("lets the server always or never win at the limits", () => {
    expect(serverWins(3, 1, 100)).toBe(100);
    expect(serverWins(3, 0, 100)).toBe(0);
  });

  it("gives the same points for the same seed and other points for another seed", () => {
    const draw = (seed: number): string[] => {
      const source = createPointSource(seed);
      return Array.from({ length: 50 }, () => source.next("playerA"));
    };
    expect(draw(5)).toEqual(draw(5));
    expect(draw(5)).not.toEqual(draw(6));
  });

  it("names the other player when the receiver wins", () => {
    expect(createPointSource(1, 0).next("playerB")).toBe("playerA");
  });

  it("rejects an invalid probability or seed", () => {
    expect(() => createPointSource(1, 1.5)).toThrow(/probability/);
    expect(() => createPointSource(1, Number.NaN)).toThrow(/probability/);
    expect(() => createPointSource(-1)).toThrow(/seed/);
  });
});
