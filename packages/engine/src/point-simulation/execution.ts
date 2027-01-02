/**
 * Execution (Ausführung): whether and how well a chosen shot succeeds.
 * See docs/design/02-punktsimulation.md ("Ausführung", "Rechenmodell"). Rally shots and
 * serves use the same model. Energy follows with issue #105.
 */
import type { Balancing, Risk, Span } from "../balancing/balancing";
import {
  crossedNet,
  toCourtPoint,
  toPlayerView,
  type Coordinate,
  type CourtHalf,
} from "../court/court";
import { nextNormalPair } from "../rng/draws";
import { nextFloat, type RngStreams } from "../rng/rng";
import { FULL_PERCENTAGE, logistic, valueAtShare } from "./curves";

/** One result of the model with its intermediate values (issue #108). */
export type ModelResult<Influence extends string> = {
  /** Weighted contribution of each influence. */
  readonly contributions: { readonly [I in Influence]: number };
  readonly weightedSum: number;
  readonly result: number;
};

/** Result with the surcharge for a poor arrival, which is already part of `result`. */
export type SurchargedResult<Influence extends string> = ModelResult<Influence> & {
  readonly surcharge: number;
};

/** What the model calculates with. */
export type ExecutionInput = {
  readonly skill: number;
  readonly risk: Risk;
  /** 100 for a serve. */
  readonly arrivalQuality: number;
  /** Speeds of the chosen shot or serve type. */
  readonly ballSpeedSpan: Span;
  /** Speed share of the shot type at arrival quality 0; 1 for a serve. */
  readonly lowestSpeedShare: number;
};

/** All results of the model, before anything is drawn. */
export type ExecutionModel = {
  /** Probability from 0 to 1; the surcharge is added. */
  readonly net: SurchargedResult<"skill" | "safety">;
  /** Standard deviation in decimeters; the surcharge is a factor. */
  readonly scatter: SurchargedResult<"arrivalQuality" | "skill">;
  /**
   * Meters per second; the initial speed for a serve. The speed share after a poor arrival
   * is part of the result only, not an intermediate value of its own (issue #230).
   */
  readonly ballSpeed: ModelResult<"risk" | "skill">;
};

/** Where the ball goes: it gets stuck in the net or comes down somewhere. */
export type BallEnd =
  | { readonly kind: "net"; readonly netSpot: Coordinate }
  | { readonly kind: "bounce"; readonly bouncePoint: Coordinate };

/** A chosen shot, ready to be hit. */
export type ShotToExecute = ExecutionInput & {
  readonly hitterHalf: CourtHalf;
  /** Contact point, or the position of the server. */
  readonly start: Coordinate;
  readonly targetPoint: Coordinate;
};

/** Result of a hit shot. Whether a bounce is in or out depends on the field to hit. */
export type Execution = {
  readonly model: ExecutionModel;
  readonly ballEnd: BallEnd;
  readonly rngStreams: RngStreams;
};

/** 0 from the threshold upwards, growing linearly to 1 at arrival quality 0. */
function arrivalShortfall(arrivalQuality: number, belowArrivalQuality: number): number {
  return Math.max(0, (belowArrivalQuality - arrivalQuality) / belowArrivalQuality);
}

/** 0 from the threshold upwards, 1 at arrival quality 0, growing with the square. */
function poorArrivalShare(
  arrivalQuality: number,
  { belowArrivalQuality }: Balancing["poorArrival"],
): number {
  const shortfall = arrivalShortfall(arrivalQuality, belowArrivalQuality);
  return shortfall * shortfall;
}

/** 1 from the threshold upwards, falling linearly to the lowest share at arrival quality 0. */
function speedShare(
  { arrivalQuality, lowestSpeedShare }: ExecutionInput,
  { belowArrivalQuality }: Balancing["ballSpeed"]["speedShare"],
): number {
  return 1 - (1 - lowestSpeedShare) * arrivalShortfall(arrivalQuality, belowArrivalQuality);
}

/** Calculates net probability, scatter and ball speed without any randomness. */
export function executionModel(
  input: ExecutionInput,
  balancing: Pick<Balancing, "ballSpeed" | "net" | "poorArrival" | "scatter">,
): ExecutionModel {
  const { skill, risk, arrivalQuality, ballSpeedSpan } = input;
  const { ballSpeed, net, poorArrival, scatter } = balancing;
  const poorShare = poorArrivalShare(arrivalQuality, poorArrival);

  const netContributions = {
    skill: skill * net.skillWeight,
    safety: (FULL_PERCENTAGE - risk) * net.safetyWeight,
  };
  const netSum = netContributions.skill + netContributions.safety;
  const netSurcharge = poorArrival.maxNetProbabilityIncrease * poorShare;

  const scatterContributions = {
    arrivalQuality: arrivalQuality * scatter.arrivalQualityWeight,
    skill: skill * scatter.skillWeight,
  };
  const scatterSum = scatterContributions.arrivalQuality + scatterContributions.skill;
  const scatterSurcharge = 1 + (poorArrival.maxScatterFactor - 1) * poorShare;

  const speedContributions = {
    risk: risk * ballSpeed.riskWeight,
    skill: skill * ballSpeed.skillWeight,
  };
  const speedSum = speedContributions.risk + speedContributions.skill;

  return {
    net: {
      contributions: netContributions,
      weightedSum: netSum,
      surcharge: netSurcharge,
      result: valueAtShare(net.probability, logistic(netSum, net.curve)) + netSurcharge,
    },
    scatter: {
      contributions: scatterContributions,
      weightedSum: scatterSum,
      surcharge: scatterSurcharge,
      result:
        valueAtShare(scatter.deviation, logistic(scatterSum, scatter.curve)) * scatterSurcharge,
    },
    ballSpeed: {
      contributions: speedContributions,
      weightedSum: speedSum,
      result:
        valueAtShare(ballSpeedSpan, speedSum / FULL_PERCENTAGE) *
        speedShare(input, ballSpeed.speedShare),
    },
  };
}

/** Where the straight line from the start to the target crosses the net (issue #165). */
function netSpot(start: Coordinate, targetPoint: Coordinate): Coordinate {
  const share = start.y / (start.y - targetPoint.y);
  return toCourtPoint({ x: start.x + (targetPoint.x - start.x) * share, y: 0 });
}

/**
 * Hits the ball: draws net or not from the stream `pointSimulation` and, if it gets over,
 * the scatter from the stream `bouncePoint` (ADR 0016).
 */
export function executeShot(
  shot: ShotToExecute,
  rngStreams: RngStreams,
  balancing: Pick<Balancing, "ballSpeed" | "net" | "poorArrival" | "scatter">,
): Execution {
  const { hitterHalf, start, targetPoint } = shot;
  const model = executionModel(shot, balancing);
  const stuckInNet: BallEnd = { kind: "net", netSpot: netSpot(start, targetPoint) };

  const netDraw = nextFloat(rngStreams.pointSimulation);
  const afterNet = { ...rngStreams, pointSimulation: netDraw.rngStream };
  if (netDraw.value < model.net.result) {
    return { model, ballEnd: stuckInNet, rngStreams: afterNet };
  }

  const scatterDraw = nextNormalPair(rngStreams.bouncePoint);
  const [sideways, lengthwise] = scatterDraw.values;
  // Added in the view of the hitter, so that both halves behave the same.
  const target = toPlayerView(targetPoint, hitterHalf);
  const bouncePoint = toCourtPoint(
    toPlayerView(
      {
        x: target.x + sideways * model.scatter.result,
        y: target.y + lengthwise * model.scatter.result,
      },
      hitterHalf,
    ),
  );
  const ballEnd: BallEnd = crossedNet(bouncePoint, hitterHalf)
    ? { kind: "bounce", bouncePoint }
    : stuckInNet;
  return {
    model,
    ballEnd,
    rngStreams: { ...afterNet, bouncePoint: scatterDraw.rngStream },
  };
}
