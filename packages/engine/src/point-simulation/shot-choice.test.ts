import { describe, expect, it } from "vitest";
import { TEST_BALANCING } from "../balancing/test-balancing";
import { createTestPlayer } from "../player/test-player";
import { createRngStreams, nextFloat, type RngStream } from "../rng/rng";
import { chooseAirShot, chooseRallyShot, chooseServe } from "./shot-choice";
import { filterShotTypes } from "./situation-filter";

const DRAWS = 20000;
const NO_SHOTS = { power: 0, topspin: 0, slice: 0, dropShot: 0, lob: 0 };
const START = createRngStreams(4711).pointSimulation;

function shares<T extends { readonly rngStream: RngStream }>(
  choose: (rngStream: RngStream) => T,
  nameOf: (choice: T) => string,
): Record<string, number> {
  const counts: Record<string, number> = {};
  let rngStream: RngStream = START;
  for (let i = 0; i < DRAWS; i++) {
    const choice = choose(rngStream);
    const name = nameOf(choice);
    counts[name] = (counts[name] ?? 0) + 1 / DRAWS;
    rngStream = choice.rngStream;
  }
  return counts;
}

/** The streams after 0, 1, 2 … draws, for checks draw by draw. */
function successiveStreams(count: number): readonly RngStream[] {
  const streams: RngStream[] = [START];
  for (let i = 1; i < count; i++) {
    streams.push(nextFloat(streams.at(-1) ?? START).rngStream);
  }
  return streams;
}

describe("chooseRallyShot", () => {
  const SITUATION = {
    player: createTestPlayer(),
    courtHalf: "lower",
    shotSide: "forehand",
    arrivalQuality: 60,
    opponentHandedness: "right",
    opponentPosition: { x: 41, y: 100 },
    tactics: {
      shotMix: { power: 20, topspin: 55, slice: 17, dropShot: 3, lob: 5 },
      targetSide: { forehand: 50, backhand: 50 },
      risk: "medium",
    },
  } as const;
  const choose = (rngStream: RngStream) => chooseRallyShot(SITUATION, rngStream, TEST_BALANCING);

  it("draws shot types and sides as often as their probabilities say", () => {
    const { valuesPerShotType } = choose(START);
    const types = shares(choose, (choice) => choice.shotType);
    for (const [type, { probability }] of Object.entries(valuesPerShotType)) {
      expect(Math.abs((types[type] ?? 0) - probability)).toBeLessThan(0.015);
    }
    const sides = shares(choose, (choice) => choice.targetSide);
    expect(Math.abs((sides["forehand"] ?? 0) - 0.8)).toBeLessThan(0.015);
  });

  it("returns the intermediate values of shot and target choice", () => {
    const choice = choose(START);
    expect(choice.valuesPerShotType).toEqual(
      filterShotTypes(
        {
          player: SITUATION.player,
          shotSide: "forehand",
          arrivalQuality: 60,
          opponentDistanceFromNet: 100,
          shotMix: SITUATION.tactics.shotMix,
        },
        TEST_BALANCING,
      ),
    );
    expect(choice.targetSideProbabilities.forehand).toBeCloseTo(0.8, 10);
    expect(choice.lineMargin).toBe(12);
  });

  it("aims at the drawn side with the drawn shot type and the risk of the tactics", () => {
    const tactics = {
      shotMix: { power: 0, topspin: 0, slice: 0, dropShot: 100, lob: 0 },
      targetSide: { forehand: 0, backhand: 100 },
      risk: "aggressive",
    } as const;
    const situation = { ...SITUATION, arrivalQuality: 100, tactics };
    const choice = chooseRallyShot(situation, START, TEST_BALANCING);
    expect(choice).toMatchObject({
      shotType: "dropShot",
      targetSide: "backhand",
      lineMargin: 5,
      targetPoint: { x: 36, y: 25 },
    });
  });

  it("uses exactly two draws and gives the same result for the same stream", () => {
    expect(choose(START)).toEqual(choose(START));
    expect(choose(START).rngStream).toEqual(nextFloat(nextFloat(START).rngStream).rngStream);
  });

  it("draws first the shot type, then the side (ADR 0016)", () => {
    const { valuesPerShotType: values, targetSideProbabilities: sides } = choose(START);
    const upToTopspin = values.power.probability + values.topspin.probability;
    for (const rngStream of successiveStreams(200)) {
      const first = nextFloat(rngStream);
      const second = nextFloat(first.rngStream);
      const choice = choose(rngStream);
      expect(["power", "topspin"].includes(choice.shotType)).toBe(first.value < upToTopspin);
      expect(choice.targetSide === "forehand").toBe(second.value < sides.forehand);
    }
  });

  it.each(["volley", "smash"] as const)("draws only the side of a %s, not its type", (shotType) => {
    for (const rngStream of successiveStreams(50)) {
      const draw = nextFloat(rngStream);
      const choice = chooseAirShot(shotType, SITUATION, rngStream, TEST_BALANCING);
      expect(choice.shotType).toBe(shotType);
      expect(choice.rngStream).toEqual(draw.rngStream);
      const sides = choice.targetSideProbabilities;
      expect(choice.targetSide === "forehand").toBe(draw.value < sides.forehand);
      expect(sides).toEqual(choose(rngStream).targetSideProbabilities);
    }
  });

  it.each([
    ["volley", 70],
    ["smash", 80],
  ] as const)("uses the depth of the %s and no other shot type", (shotType, y) => {
    const { targetChoice } = TEST_BALANCING;
    const safeTargetDepth = { ...targetChoice.safeTargetDepth, volley: 70, smash: 80 };
    const balancing = { ...TEST_BALANCING, targetChoice: { ...targetChoice, safeTargetDepth } };
    const choice = chooseAirShot(shotType, { ...SITUATION, arrivalQuality: 0 }, START, balancing);
    expect(choice.targetPoint).toEqual({ x: 0, y });
  });

  it("passes on half, shot side, arrival and the handedness of the opponent", () => {
    // Everything is the other way round than above: upper half, backhand, left-handed
    // opponent, who stands on his forehand side near the net.
    const situation = {
      ...SITUATION,
      courtHalf: "upper",
      shotSide: "backhand",
      arrivalQuality: 65,
      opponentHandedness: "left",
      opponentPosition: { x: -41, y: -60 },
      tactics: { ...SITUATION.tactics, shotMix: { ...NO_SHOTS, topspin: 100 } },
    } as const;
    const choice = chooseRallyShot(situation, START, TEST_BALANCING);
    expect(choice.targetSideProbabilities.forehand).toBeCloseTo(0.2, 10);
    // Two-handed backhand of an average player: power is 3 above his own average.
    expect(choice.valuesPerShotType.power.personalShotDemand).toBeCloseTo(62, 10);
    expect(choice.valuesPerShotType.lob.suitability).toBeCloseTo(1 + 4 * (59 / 119), 10);

    // Arrival quality 65 is half of the way to the side: 14.5 of 29 dm, 107 dm deep.
    const targets = (["forehand", "backhand"] as const).map((side) => {
      const targetSide = { forehand: 0, backhand: 0, [side]: 100 };
      const tactics = { ...situation.tactics, targetSide };
      return chooseRallyShot({ ...situation, tactics }, START, TEST_BALANCING).targetPoint;
    });
    expect(targets).toEqual([
      { x: -15, y: -107 },
      { x: 15, y: -107 },
    ]);
  });
});

describe("chooseServe", () => {
  const SITUATION = {
    courtHalf: "upper",
    serviceSide: "deuce",
    receiverHandedness: "right",
    tactics: {
      serveMix: { power: 50, kick: 30, slice: 20 },
      targetSide: { forehand: 25, backhand: 75 },
      risk: "medium",
    },
  } as const;
  const choose = (rngStream: RngStream) => chooseServe(SITUATION, rngStream, TEST_BALANCING);

  it("draws serve types and sides directly from the tactics", () => {
    const types = shares(choose, (choice) => choice.serveType);
    expect(Math.abs((types["power"] ?? 0) - 0.5)).toBeLessThan(0.015);
    expect(Math.abs((types["kick"] ?? 0) - 0.3)).toBeLessThan(0.015);
    expect(Math.abs((types["slice"] ?? 0) - 0.2)).toBeLessThan(0.015);
    const sides = shares(choose, (choice) => choice.targetSide);
    expect(Math.abs((sides["forehand"] ?? 0) - 0.25)).toBeLessThan(0.015);
  });

  it("returns side probabilities, line margin and the target of the drawn side", () => {
    const choice = choose(START);
    expect(choice.targetSideProbabilities).toEqual({ forehand: 0.25, backhand: 0.75 });
    expect(choice.lineMargin).toBe(4);
    // Mirrored for the upper half: wide is x = 37, middle is x = 4.
    expect(choice.targetPoint).toEqual({ x: choice.targetSide === "forehand" ? 37 : 4, y: -60 });
  });

  it("uses exactly two draws and gives the same result for the same stream", () => {
    expect(choose(START)).toEqual(choose(START));
    expect(choose(START).rngStream).toEqual(nextFloat(nextFloat(START).rngStream).rngStream);
  });

  it("draws first the serve type, then the side (ADR 0016)", () => {
    for (const rngStream of successiveStreams(200)) {
      const first = nextFloat(rngStream);
      const second = nextFloat(first.rngStream);
      const choice = choose(rngStream);
      expect(choice.serveType === "power").toBe(first.value < 0.5);
      expect(choice.targetSide === "forehand").toBe(second.value < 0.25);
    }
  });

  it("passes on half, service side, risk and the handedness of the receiver", () => {
    // Everything is the other way round than above: the forehand of a left-handed receiver
    // on the advantage side is wide on the right of the server.
    const choice = chooseServe(
      {
        courtHalf: "lower",
        serviceSide: "advantage",
        receiverHandedness: "left",
        tactics: {
          ...SITUATION.tactics,
          targetSide: { forehand: 100, backhand: 0 },
          risk: "safe",
        },
      },
      START,
      TEST_BALANCING,
    );
    expect(choice).toMatchObject({ lineMargin: 10, targetPoint: { x: 31, y: 54 } });
  });
});
