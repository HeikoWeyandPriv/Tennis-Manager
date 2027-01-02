// Plausibility of the real balancing values (ADR 0013). The tests check ranges and relations
// from the design, not the exact numbers, so that balancing does not break them.
import { describe, expect, it } from "vitest";
import { BALANCING } from "./balancing";

const {
  positions,
  skill,
  tallPlayer,
  ballSpeed,
  flightProfile,
  movement,
  arrival,
  scatter,
  net,
  poorArrival,
  situationFilter,
  targetChoice,
  netAttack,
  volley,
  maxShotsPerPoint,
  defaultTactics,
} = BALANCING;

// Court dimensions in decimeters (docs/design/balancing.md, "Platz und Koordinaten").
// Repeated from `packages/engine/src/court/court.ts`, because this package imports only
// types from the engine (ADR 0013).
const SIDELINE = 41;
const SERVICE_LINE = 64;
const BASELINE = 119;
const RUN_OFF_X = 78;
const RUN_OFF_Y = 183;

const sum = (values: object): number =>
  Object.values(values).reduce((total: number, value: number) => total + value, 0);

const fastest = (speeds: Readonly<Record<string, { readonly atHighest: number }>>): number =>
  Math.max(...Object.values(speeds).map((span) => span.atHighest));

function expectBetween(value: number, min: number, max: number): void {
  expect(value).toBeGreaterThanOrEqual(min);
  expect(value).toBeLessThanOrEqual(max);
}

describe("balancing values", () => {
  it("contain only finite numbers that are not negative", () => {
    const check = (value: unknown): void => {
      if (typeof value === "number") {
        expect(Number.isFinite(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
      } else if (typeof value === "object" && value !== null) {
        Object.values(value).forEach(check);
      }
    };
    check(BALANCING);
  });

  it.each(Object.entries(positions))("position %s lies within the run-off", (_name, position) => {
    expect(Number.isInteger(position.distanceFromCenter)).toBe(true);
    expect(Number.isInteger(position.distanceFromNet)).toBe(true);
    expectBetween(position.distanceFromCenter, 0, RUN_OFF_X);
    expectBetween(position.distanceFromNet, 1, RUN_OFF_Y);
  });

  it("receiver and recovery position lie behind the service line", () => {
    expect(positions.receiver.distanceFromNet).toBeGreaterThan(SERVICE_LINE);
    expect(positions.recovery.distanceFromNet).toBeGreaterThan(SERVICE_LINE);
  });

  it("net position lies between net and service line", () => {
    expect(positions.net.distanceFromNet).toBeLessThan(SERVICE_LINE);
  });

  it("net attacks get more likely from the baseline to the net", () => {
    expectBetween(defaultTactics.rally.netAttackPercentage, 0, 100);
    expect(Number.isInteger(defaultTactics.rally.netAttackPercentage)).toBe(true);
    expectBetween(netAttack.arrivalQualityCurve.center, 0, 100);
    const { from, to } = netAttack.closeness;
    expect(from).toBeLessThanOrEqual(BASELINE);
    expect(to).toBeLessThan(from);
    expect(to).toBeGreaterThanOrEqual(positions.net.distanceFromNet);
  });

  it("leaves a piece of the flight in which a lob can be volleyed", () => {
    expect(volley.minDistanceBeforeBounce).toBeGreaterThan(0);
    expect(volley.maxLobDistanceBeforeBounce).toBeGreaterThan(volley.minDistanceBeforeBounce);
    // Rough upper limit: a lob comes down only at the end of its flight.
    expect(volley.maxLobDistanceBeforeBounce).toBeLessThan(SERVICE_LINE);
  });

  it("the smash is the fastest shot of the rally", () => {
    const { smash, ...others } = ballSpeed.rally;
    for (const other of Object.values(others)) {
      expect(smash.atLowest).toBeGreaterThan(other.atLowest);
      expect(smash.atHighest).toBeGreaterThan(other.atHighest);
    }
  });

  it("server stands behind the baseline within the sidelines", () => {
    expect(positions.server.distanceFromNet).toBeGreaterThan(BASELINE);
    expectBetween(positions.server.distanceFromCenter, 1, SIDELINE);
  });

  it.each([
    ["side", skill.sideWeight],
    ["lowest net probability", net.probability.atHighest],
    ["highest net probability", net.probability.atLowest + poorArrival.maxNetProbabilityIncrease],
  ])("%s lies between 0 and 1", (_name, value) => {
    expectBetween(value, 0, 1);
  });

  it.each([
    ["ball speed", ballSpeed.riskWeight + ballSpeed.skillWeight],
    ["scatter", scatter.arrivalQualityWeight + scatter.skillWeight],
    ["net", net.skillWeight + net.safetyWeight],
  ])("weights of %s add up to 1", (_name, total) => {
    expect(total).toBeCloseTo(1, 10);
  });

  it("effects of tall players leave a valid running speed and skill at 215 cm", () => {
    const centimeters = 215 - tallPlayer.fromHeightCm;
    expect(centimeters).toBeGreaterThan(0);
    expectBetween(centimeters * tallPlayer.runningSpeedLossPerCm, 0, 0.5);
    expectBetween(centimeters * tallPlayer.serveSkillBonusPerCm, 0, 100);
    expectBetween(skill.backhandTypeBonus, 0, 100);
  });

  it.each([
    ["rally", defaultTactics.rally.risk],
    ["return", defaultTactics.return.risk],
    ["first serve", defaultTactics.firstServe.risk],
    ["second serve", defaultTactics.secondServe.risk],
  ])("risk of the %s is a whole number from 0 to 100", (_name, risk) => {
    expect(Number.isInteger(risk)).toBe(true);
    expectBetween(risk, 0, 100);
  });

  it.each([
    ["rally", targetChoice.lineMargin.rally, SIDELINE],
    // Both margins of the service box must leave room for a target.
    ["serve", targetChoice.lineMargin.serve, SIDELINE / 2],
  ])("more risk moves the target of the %s closer to the line", (_name, margin, max) => {
    expect(margin.atRisk0).toBeLessThan(max);
    expect(margin.atRisk0).toBeGreaterThan(margin.atRisk50);
    // At risk 100 the target lies on the line, so there must be some distance left to lose.
    expect(margin.atRisk50).toBeGreaterThan(0);
  });

  it.each([...Object.entries(ballSpeed.rally), ...Object.entries(ballSpeed.serve)])(
    "ball speed of %s is positive and grows",
    (_name, span) => {
      expect(span.atLowest).toBeGreaterThan(0);
      expect(span.atHighest).toBeGreaterThan(span.atLowest);
    },
  );

  it("better values make players faster, more accurate and safer", () => {
    expect(movement.runningSpeed.atLowest).toBeGreaterThan(0);
    expect(movement.runningSpeed.atHighest).toBeGreaterThan(movement.runningSpeed.atLowest);
    expect(movement.reactionTime.atHighest).toBeGreaterThan(0);
    expect(movement.reactionTime.atHighest).toBeLessThan(movement.reactionTime.atLowest);
    expect(scatter.deviation.atHighest).toBeLessThan(scatter.deviation.atLowest);
    expect(net.probability.atHighest).toBeLessThan(net.probability.atLowest);
  });

  // Rough upper limits: they catch a wrong unit or a slipped decimal point.
  it.each([
    ["running speed in m/s", movement.runningSpeed.atHighest, 10],
    ["reaction time in s", movement.reactionTime.atLowest, 1],
    ["follow-through in s", movement.followThrough.serve, 2],
    ["time reserve in s", arrival.fullQualityTimeReserve, 2],
    ["missed deviation in cm", arrival.missedDeviationCm, 100],
    ["fastest rally shot in m/s", fastest(ballSpeed.rally), 60],
    ["fastest serve in m/s", fastest(ballSpeed.serve), 80],
    ["scatter in dm", scatter.deviation.atLowest, SIDELINE],
    ["center of the scatter curve", scatter.curve.center, 100],
    ["center of the net curve", net.curve.center, 100],
    ["longest bounce in dm", Math.max(...Object.values(flightProfile.rally)), 100],
    ["bounce of the serve in dm", flightProfile.serve, 100],
  ])("%s is plausible", (_name, value, max) => {
    expectBetween(value, 0, max);
  });

  it("serve slows down but arrives", () => {
    // The flight time is divided by the reduced speed, so 0 would never arrive.
    expect(ballSpeed.serveFlightTimeFactor).toBeGreaterThan(0);
    expect(ballSpeed.serveFlightTimeFactor).toBeLessThanOrEqual(1);
  });

  it("poor arrival never makes a shot faster, and every ball still flies", () => {
    const { belowArrivalQuality, atArrivalQuality0 } = ballSpeed.speedShare;
    expectBetween(belowArrivalQuality, 1, 100);
    for (const share of Object.values(atArrivalQuality0)) {
      // The flight time is divided by the speed, so 0 would never arrive.
      expect(share).toBeGreaterThan(0);
      expect(share).toBeLessThanOrEqual(1);
    }
  });

  it("follow-through takes longer after the serve", () => {
    expect(movement.followThrough.serve).toBeGreaterThan(movement.followThrough.rally);
  });

  it("optimal distance shrinks from forehand to two-handed backhand", () => {
    const { forehand, oneHandedBackhand, twoHandedBackhand } = arrival.optimalDistancePerHeight;
    expect(forehand).toBeGreaterThan(oneHandedBackhand);
    expect(oneHandedBackhand).toBeGreaterThan(twoHandedBackhand);
    expectBetween(twoHandedBackhand, 0.1, 1);
    expectBetween(forehand, 0.1, 1);
  });

  it("arrival quality limits are ordered", () => {
    expect(arrival.fullQualityTimeReserve).toBeGreaterThan(0);
    expect(arrival.missedDeviationCm).toBeGreaterThan(0);
    expectBetween(arrival.justInTimeQuality, 1, 100);
    expect(arrival.bands.underPressure).toBeGreaterThan(1);
    expect(arrival.bands.underPressure).toBeLessThan(arrival.bands.comfortable);
    expectBetween(arrival.bands.comfortable, 1, 100);
    expectBetween(poorArrival.belowArrivalQuality, 1, 100);
    expect(poorArrival.maxScatterFactor).toBeGreaterThanOrEqual(1);
  });

  it.each([
    ["scatter", scatter.curve.width],
    ["net", net.curve.width],
    ["net attack", netAttack.arrivalQualityCurve.width],
    ["feasibility", situationFilter.feasibilityCurveWidth],
    ["drop shot suitability", situationFilter.suitability.dropShotDistanceScale],
  ])("curve width of %s is not 0, the formulas divide by it", (_name, width) => {
    expect(width).toBeGreaterThan(0);
  });

  it("shot demands are arrival qualities", () => {
    for (const demand of Object.values(situationFilter.shotDemand)) {
      expectBetween(demand, 0, 100);
    }
    expect(situationFilter.suitability.lobAndPowerAtNet).toBeGreaterThanOrEqual(1);
  });

  it("target depths lie in the field", () => {
    expectBetween(targetChoice.dropShotTacticalDepth, 1, SERVICE_LINE);
    for (const depth of Object.values(targetChoice.safeTargetDepth)) {
      expectBetween(depth, 1, BASELINE);
    }
  });

  it("transitions run upwards within the arrival quality, depth before side", () => {
    const { depthTransition, sideTransition, openCourtMaxProbability } = targetChoice;
    for (const { from, to } of [depthTransition, sideTransition]) {
      expectBetween(from, 0, 100);
      expectBetween(to, 0, 100);
      expect(to).toBeGreaterThan(from);
    }
    expect(depthTransition.to).toBeLessThan(sideTransition.to);
    expect(openCourtMaxProbability).toBeGreaterThanOrEqual(0.5);
    expect(openCourtMaxProbability).toBeLessThan(1);
  });

  it("flight profiles and the shot limit are positive", () => {
    for (const distance of [...Object.values(flightProfile.rally), flightProfile.serve]) {
      expect(distance).toBeGreaterThan(0);
    }
    expect(Number.isInteger(maxShotsPerPoint)).toBe(true);
    // Far above any normal rally, otherwise the safeguard would end regular points.
    expect(maxShotsPerPoint).toBeGreaterThanOrEqual(50);
  });

  it.each([
    ["shot mix", defaultTactics.rally.shotMix],
    ["mix of the first serve", defaultTactics.firstServe.serveMix],
    ["mix of the second serve", defaultTactics.secondServe.serveMix],
    ["target side in the rally", defaultTactics.rally.targetSide],
    ["target side of the first serve", defaultTactics.firstServe.targetSide],
    ["target side of the second serve", defaultTactics.secondServe.targetSide],
  ])("%s has whole percentages that add up to 100", (_name, mix) => {
    expect(Object.values(mix).every((share) => Number.isInteger(share))).toBe(true);
    expect(sum(mix)).toBe(100);
  });
});
