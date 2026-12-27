import { describe, expect, it } from "vitest";
import { createRngStreams } from "../rng/rng";
import { drawNetAttack, netAttackProbability, type NetAttackSituation } from "./net-attack";

// Own test values, independent of `config/` (ADR 0008).
const BALANCING = {
  netAttack: {
    arrivalQualityCurve: { center: 70, width: 10 },
    closeness: { from: 120, to: 60 },
  },
};
const AT_BASELINE: NetAttackSituation = {
  netAttackPercentage: 40,
  arrivalQuality: 70,
  distanceFromNet: 120,
};

const probability = (changes: Partial<NetAttackSituation>): number =>
  netAttackProbability({ ...AT_BASELINE, ...changes }, BALANCING);

describe("netAttackProbability", () => {
  it.each([
    [0, 0],
    [40, 0.2],
    [100, 0.5],
  ])("is half of a frequency of %s % at the center of the curve", (netAttackPercentage, chance) => {
    expect(probability({ netAttackPercentage })).toBeCloseTo(chance, 10);
  });

  it.each([
    // 1 / (1 + e^3), 1 / (1 + e^-1) and 1 / (1 + e^-3) of 40 %.
    [40, 0.4 * 0.04742587],
    [80, 0.4 * 0.73105858],
    [100, 0.4 * 0.95257413],
  ])("grows with the arrival quality: %s", (arrivalQuality, chance) => {
    expect(probability({ arrivalQuality })).toBeCloseTo(chance, 7);
  });

  it.each([
    ["behind the baseline", 150, 0.2],
    ["at the baseline", 120, 0.2],
    // A quarter and half of the missing 0.8 are added.
    ["a quarter of the way", 105, 0.4],
    ["halfway", 90, 0.6],
    ["at the service line", 60, 1],
    ["at the net", 10, 1],
  ])("grows with the closeness to the net: %s", (_name, distanceFromNet, chance) => {
    expect(probability({ distanceFromNet })).toBeCloseTo(chance, 10);
  });

  it("is certain in front of the service line even without tactics and with a poor arrival", () => {
    expect(probability({ netAttackPercentage: 0, arrivalQuality: 1, distanceFromNet: 59 })).toBe(1);
  });
});

describe("drawNetAttack", () => {
  it("attacks as often as the probability says", () => {
    let rngStream = createRngStreams(7).pointSimulation;
    let attacks = 0;
    const DRAWS = 5000;
    for (let i = 0; i < DRAWS; i += 1) {
      const drawn = drawNetAttack(AT_BASELINE, rngStream, BALANCING);
      attacks += drawn.isNetAttack ? 1 : 0;
      rngStream = drawn.rngStream;
    }
    expect(attacks / DRAWS).toBeGreaterThan(0.18);
    expect(attacks / DRAWS).toBeLessThan(0.22);
  });

  it("never attacks at 0 and always at 1, with the same draw", () => {
    const { pointSimulation } = createRngStreams(3);
    const never = { ...AT_BASELINE, netAttackPercentage: 0 };
    const always = { ...AT_BASELINE, distanceFromNet: 30 };
    const [no, yes] = [never, always].map((s) => drawNetAttack(s, pointSimulation, BALANCING));
    expect(no?.isNetAttack).toBe(false);
    expect(yes?.isNetAttack).toBe(true);
    expect(no?.rngStream).toEqual(yes?.rngStream);
    expect(no?.rngStream).not.toEqual(pointSimulation);
  });
});
