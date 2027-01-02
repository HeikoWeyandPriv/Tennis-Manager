/**
 * Balancing values for the tests of the engine; not exported from the package (issue #165).
 * They are the start values of docs/design/balancing.md, so that the calculated examples
 * there can be tested. They do not follow later changes in `config/`: balancing must not
 * break tests of the engine (ADR 0008).
 */
import type { Balancing } from "./balancing";

const BALANCED = { forehand: 50, backhand: 50 };

export const TEST_BALANCING: Balancing = {
  positions: {
    server: { distanceFromCenter: 5, distanceFromNet: 119 },
    receiver: { distanceFromCenter: 28, distanceFromNet: 130 },
    recovery: { distanceFromCenter: 0, distanceFromNet: 119 },
    net: { distanceFromCenter: 0, distanceFromNet: 30 },
  },
  skill: { sideWeight: 0.5, backhandTypeBonus: 5 },
  tallPlayer: { fromHeightCm: 190, runningSpeedLossPerCm: 0.004, serveSkillBonusPerCm: 0.5 },
  ballSpeed: {
    rally: {
      power: { atLowest: 30, atHighest: 38 },
      topspin: { atLowest: 22, atHighest: 30 },
      slice: { atLowest: 18, atHighest: 24 },
      dropShot: { atLowest: 10, atHighest: 12 },
      lob: { atLowest: 12, atHighest: 16 },
      volley: { atLowest: 18, atHighest: 26 },
      smash: { atLowest: 32, atHighest: 42 },
    },
    serve: {
      power: { atLowest: 45, atHighest: 55 },
      kick: { atLowest: 35, atHighest: 42 },
      slice: { atLowest: 38, atHighest: 46 },
    },
    riskWeight: 0.5,
    skillWeight: 0.5,
    serveFlightTimeFactor: 0.8,
    speedShare: {
      belowArrivalQuality: 75,
      atArrivalQuality0: {
        power: 1,
        topspin: 1,
        slice: 1,
        dropShot: 1,
        lob: 1,
        volley: 1,
        smash: 1,
      },
    },
  },
  flightProfile: {
    rally: { power: 35, topspin: 30, slice: 20, dropShot: 10, lob: 30, volley: 20, smash: 40 },
    serve: 66,
  },
  movement: {
    runningSpeed: { atLowest: 3.4, atHighest: 4.6 },
    reactionTime: { atLowest: 0.35, atHighest: 0.15 },
    followThrough: { rally: 0.5, serve: 0.8 },
  },
  arrival: {
    optimalDistancePerHeight: { forehand: 0.55, oneHandedBackhand: 0.5, twoHandedBackhand: 0.45 },
    fullQualityTimeReserve: 0.4,
    justInTimeQuality: 40,
    missedDeviationCm: 30,
    bands: { comfortable: 75, underPressure: 50 },
  },
  scatter: {
    deviation: { atLowest: 15, atHighest: 2 },
    arrivalQualityWeight: 0.6,
    skillWeight: 0.4,
    curve: { center: 50, width: 14 },
  },
  net: {
    probability: { atLowest: 0.25, atHighest: 0.02 },
    skillWeight: 0.7,
    safetyWeight: 0.3,
    curve: { center: 35, width: 10 },
  },
  poorArrival: {
    belowArrivalQuality: 50,
    maxScatterFactor: 3,
    maxNetProbabilityIncrease: 0.45,
  },
  situationFilter: {
    shotDemand: { power: 65, topspin: 40, slice: 15, dropShot: 70, lob: 10 },
    feasibilityCurveWidth: 8,
    suitability: { dropShotDistanceScale: 30, lobAndPowerAtNet: 5 },
  },
  targetChoice: {
    lineMargin: {
      rally: { atRisk0: 22, atRisk50: 12 },
      serve: { atRisk0: 11.5, atRisk50: 4 },
    },
    dropShotTacticalDepth: 25,
    safeTargetDepth: {
      power: 91,
      topspin: 91,
      slice: 91,
      dropShot: 50,
      lob: 91,
      volley: 91,
      smash: 91,
    },
    depthTransition: { from: 0, to: 50 },
    sideTransition: { from: 40, to: 90 },
    openCourtMaxProbability: 0.8,
  },
  netAttack: {
    arrivalQualityCurve: { center: 75, width: 8 },
    closeness: { from: 119, to: 64 },
  },
  volley: { minDistanceBeforeBounce: 20, maxLobDistanceBeforeBounce: 30 },
  maxShotsPerPoint: 100,
  defaultTactics: {
    rally: {
      shotMix: { power: 20, topspin: 55, slice: 17, dropShot: 3, lob: 5 },
      targetSide: BALANCED,
      risk: 50,
      netAttackPercentage: 5,
    },
    firstServe: {
      serveMix: { power: 50, kick: 25, slice: 25 },
      targetSide: BALANCED,
      risk: 50,
    },
    secondServe: {
      serveMix: { power: 0, kick: 60, slice: 40 },
      targetSide: BALANCED,
      risk: 10,
    },
    return: { risk: 50 },
  },
};
