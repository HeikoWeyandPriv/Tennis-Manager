import { describe, expect, it } from "vitest";
import { FIGURES, isWithinChance, measureAll, rate } from "./figures.ts";
import type { Measurements } from "./figures.ts";
import { PAIRINGS } from "./pairings.ts";
import type { PairingResult } from "./play.ts";
import { emptyTally } from "./tally.ts";
import type { Tally } from "./tally.ts";

/** Result of a pairing whose batches all hold the same counts. */
function resultOf(id: string, change: (tally: Tally) => void, batches = 2): PairingResult {
  const pairing = PAIRINGS.find((candidate) => candidate.id === id);
  if (pairing === undefined) {
    throw new Error(`Unknown pairing ${id}.`);
  }
  const tally = emptyTally();
  change(tally);
  return { pairing, batches: Array.from({ length: batches }, () => tally), brokenOff: [] };
}
const valueOf = (measurements: Measurements, id: string): number | undefined => {
  expect(
    FIGURES.some((figure) => figure.id === id),
    id,
  ).toBe(true);
  return measurements[id]?.value;
};

describe("FIGURES", () => {
  it("has unique ids and a target for every common pairing", () => {
    expect(new Set(FIGURES.map(({ id }) => id)).size).toBe(FIGURES.length);
    const winRates = FIGURES.filter(({ group }) => group === "winRates");
    expect(winRates).toHaveLength(2 * 16);
    expect(winRates.every(({ benchmark }) => benchmark !== null)).toBe(true);
  });
});

describe("tolerances", () => {
  // As described in docs/design/balancing.md, "Toleranzen".
  it.each([
    ["winRates.even.1-10.11-50", 5, 15],
    ["archetypes.bigServer.artist", 10, 15],
    ["serve.even.1-10.firstServesIn", 3, 9],
    ["serve.varied.over1000.secondServePointsWon", 3, 9],
    ["levels.even.atp.servePointsWon", 3, 9],
    ["levels.even.itf.serviceGamesHeld", 3, 9],
    ["levels.even.atp.aces", 1.5, 4.5],
    ["levels.varied.challenger.doubleFaults", 1.5, 4.5],
    ["rallies.even.length.atp", 0.5, 1.5],
    ["rallies.even.shortPoints", 5, 15],
    ["rallies.even.winnersWithAces", 5, 15],
    ["rallies.even.forcedErrors", 5, 15],
    ["rallies.even.unforcedErrors", 5, 15],
    ["rallies.even.netAttackPoints", 5, 15],
    ["rallies.even.dropShotWinners", 5, 15],
    ["rallies.even.returnDepth.deep", 5, 15],
  ])("%s: ±%d and ±%d", (id, met, warning) => {
    const figure = FIGURES.find((candidate) => candidate.id === id);
    expect(figure?.benchmark?.tolerance).toEqual({ met, warning });
  });
});

describe("measureAll", () => {
  it.each([
    ["1-10", "atp"],
    ["11-50", "atp"],
    ["51-100", "atp"],
    ["101-200", "challenger"],
    ["201-300", "challenger"],
    ["301-500", "itf"],
    ["501-1000", "itf"],
    ["over1000", "itf"],
  ])("rank %s belongs to the level %s", (range, level) => {
    const measurements = measureAll([
      resultOf(`ranks.even.${range}.${range}`, (tally) => {
        tally.matches = 1;
        tally.points = 100;
      }),
    ]);
    const levels = ["atp", "challenger", "itf"].filter(
      (id) => valueOf(measurements, `levels.even.${id}.pointsPerMatch`) !== undefined,
    );
    expect(levels).toEqual([level]);
  });

  it("win rate and share of points of the better player", () => {
    const measurements = measureAll([
      resultOf("ranks.even.1-10.11-50", (tally) => {
        tally.matches = 10;
        tally.matchesWon = 7;
        tally.points = 1000;
        tally.players.playerA.pointsWon = 540;
      }),
    ]);
    expect(valueOf(measurements, "winRates.even.1-10.11-50")).toBeCloseTo(70);
    expect(valueOf(measurements, "pointShares.even.1-10.11-50")).toBeCloseTo(54);
    // Nothing was counted for the others.
    expect(valueOf(measurements, "winRates.varied.1-10.11-50")).toBeUndefined();
    expect(valueOf(measurements, "winRates.even.1-10.51-100")).toBeUndefined();
  });

  it("serve figures follow the rank of the server, on both sides", () => {
    const measurements = measureAll([
      resultOf("ranks.even.1-10.11-50", ({ players: { playerA, playerB } }) => {
        Object.assign(playerA, { servePoints: 100, firstServesIn: 60, firstServePointsWon: 45 });
        Object.assign(playerB, {
          servePoints: 100,
          firstServesIn: 50,
          secondServePoints: 50,
          secondServePointsWon: 20,
          doubleFaults: 5,
        });
      }),
      resultOf("ranks.even.11-50.51-100", ({ players: { playerA } }) => {
        Object.assign(playerA, { servePoints: 100, firstServesIn: 70 });
      }),
    ]);
    expect(valueOf(measurements, "serve.even.1-10.firstServesIn")).toBeCloseTo(60);
    expect(valueOf(measurements, "serve.even.1-10.firstServePointsWon")).toBeCloseTo(75);
    expect(valueOf(measurements, "serve.even.11-50.firstServesIn")).toBeCloseTo(60);
    expect(valueOf(measurements, "serve.even.11-50.secondServesIn")).toBeCloseTo(90);
    expect(valueOf(measurements, "serve.even.11-50.secondServePointsWon")).toBeCloseTo(40);
  });

  it("levels only count pairings within the level", () => {
    const addAces =
      (aces: number) =>
      ({ players: { playerA } }: Tally): void => {
        Object.assign(playerA, {
          servePoints: 100,
          servePointsWon: 60,
          serviceGames: 20,
          serviceGamesHeld: 15,
          doubleFaults: 4,
          aces,
        });
      };
    const measurements = measureAll([
      resultOf("ranks.even.1-10.51-100", addAces(10)),
      resultOf("ranks.even.51-100.101-200", addAces(50)),
      resultOf("ranks.even.201-300.201-300", addAces(5)),
    ]);
    expect(valueOf(measurements, "levels.even.atp.aces")).toBeCloseTo(10);
    expect(valueOf(measurements, "levels.even.atp.doubleFaults")).toBeCloseTo(4);
    expect(valueOf(measurements, "levels.even.atp.servePointsWon")).toBeCloseTo(60);
    expect(valueOf(measurements, "levels.even.atp.serviceGamesHeld")).toBeCloseTo(75);
    expect(valueOf(measurements, "levels.even.challenger.aces")).toBeCloseTo(5);
    expect(valueOf(measurements, "levels.even.itf.aces")).toBeUndefined();
  });

  it("figures of the rallies", () => {
    const measurements = measureAll([
      resultOf("ranks.even.1-10.1-10", (tally) => {
        tally.matches = 2;
        tally.points = 200;
        tally.shots = 940;
        tally.shortPoints = 124;
        tally.netAttackPoints = 48;
        Object.assign(tally.pointEndings, {
          ace: 20,
          winner: 40,
          forcedError: 66,
          unforcedError: 64,
          doubleFault: 10,
        });
        Object.assign(tally.returnDepth, { serviceBox: 25, middle: 50, deep: 25 });
        Object.assign(tally.rallyDepth, { serviceBox: 1, middle: 1, deep: 8 });
        Object.assign(tally.shotTypes.dropShot, { hit: 50, winners: 10, errors: 5 });
      }),
    ]);
    const expected = {
      "levels.even.atp.pointsPerMatch": 100,
      "rallies.even.length.atp": 4.7,
      "rallies.even.shortPoints": 62,
      "rallies.even.winnersWithAces": 30,
      "rallies.even.forcedErrors": 33,
      "rallies.even.unforcedErrors": 32,
      "rallies.even.netAttackPoints": 24,
      "rallies.even.dropShotWinners": 20,
      "rallies.even.returnDepth.serviceBox": 25,
      "rallies.even.returnDepth.middle": 50,
      "rallies.even.returnDepth.deep": 25,
      "rallies.even.rallyDepth.deep": 80,
      "shotTypes.even.dropShot.winners": 20,
      "shotTypes.even.dropShot.errors": 10,
    };
    for (const [id, value] of Object.entries(expected)) {
      expect(valueOf(measurements, id), id).toBeCloseTo(value);
    }
  });

  it("archetypes and attributes", () => {
    const measurements = measureAll([
      resultOf("archetypes.bigServer.artist", (tally) => {
        tally.matches = 10;
        tally.matchesWon = 4;
      }),
      resultOf("attributes.quickness", (tally) => {
        tally.matches = 10;
        tally.matchesWon = 9;
        tally.points = 100;
        tally.players.playerA.pointsWon = 58;
      }),
    ]);
    expect(measurements).toMatchObject({
      "archetypes.bigServer.artist": { value: 40 },
      "attributeWins.quickness": { value: 90 },
      "attributePoints.quickness": { value: expect.closeTo(58) as number },
    });
    expect(Object.keys(measurements)).toHaveLength(3);
  });

  it("the standard error of a win rate shrinks with more matches and is never 0", () => {
    const errorFor = (matches: number, matchesWon: number): number => {
      const id = "archetypes.bigServer.artist";
      const result = resultOf(id, (tally) => Object.assign(tally, { matches, matchesWon }));
      return measureAll([result])[id]!.standardError;
    };
    // 1000 matches in two batches: about 1.6 percentage points at 50 percent.
    expect(errorFor(500, 250)).toBeCloseTo(1.58, 1);
    expect(errorFor(50, 25)).toBeGreaterThan(errorFor(500, 250));
    expect(errorFor(500, 500)).toBeGreaterThan(0);
  });

  it("the standard error of the other figures comes from the batches", () => {
    const [low, high] = [50, 54].map((pointsWon) =>
      resultOf("attributes.lob", (tally) => {
        tally.points = 100;
        tally.players.playerA.pointsWon = pointsWon;
      }),
    ) as [PairingResult, PairingResult];
    const mixed = { ...low, batches: [low.batches[0]!, high.batches[0]!] };
    // Standard deviation 2.83 divided by the square root of 2.
    expect(measureAll([mixed])["attributePoints.lob"]!.standardError).toBeCloseTo(2);
    // Without any difference between the batches: that of 200 independent points.
    expect(measureAll([low])["attributePoints.lob"]!.standardError).toBeCloseTo(3.5, 1);
  });
});

it("a rare event that never happened still has a standard error", () => {
  const result = resultOf("ranks.even.1-10.1-10", (tally) => {
    tally.shotTypes.dropShot.hit = 10;
  });
  const { value, standardError } = measureAll([result])["shotTypes.even.dropShot.errors"]!;
  expect(value).toBe(0);
  expect(standardError).toBeGreaterThan(1);
});

describe("rate", () => {
  const benchmark = { target: 60, tolerance: { met: 5, warning: 15 } };
  it.each([
    [60, "met"],
    [65, "met"],
    [55, "met"],
    [65.1, "missed"],
    [45.1, "missed"],
    [45, "warning"],
    [75, "warning"],
    [100, "warning"],
  ] as const)("%d is %s", (value, expected) => {
    expect(rate(benchmark, value)).toBe(expected);
  });

  it("is not misled by calculation errors at the limits", () => {
    const { target, tolerance } = { target: 62, tolerance: { met: 5, warning: 15 } };
    expect(rate({ target, tolerance }, (570 / 1000) * 100)).toBe("met");
    expect(rate({ target: 71, tolerance }, (560 / 1000) * 100)).toBe("warning");
  });

  it("needs a target and a tolerance", () => {
    expect(rate(null, 60)).toBeNull();
    expect(rate({ target: 60, tolerance: null }, 60)).toBeNull();
  });
});

describe("isWithinChance", () => {
  // Two standard errors of the difference: 2 × √(3² + 4²) = 10.
  const before = { value: 50, standardError: 3 };
  it.each([
    [59.9, true],
    [40.1, true],
    [60.1, false],
    [39.9, false],
  ])("50 to %d: %s", (value, expected) => {
    expect(isWithinChance({ value, standardError: 4 }, before)).toBe(expected);
  });
});
