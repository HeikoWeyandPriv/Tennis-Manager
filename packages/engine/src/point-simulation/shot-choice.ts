/**
 * Shot choice (Schlagwahl): draws shot type and target side from the probabilities.
 * See docs/design/02-punktsimulation.md ("Schlagwahl"). Both draws come from the stream
 * `pointSimulation`, first the type, then the side; a ball out of the air has no type to draw
 * (ADR 0016).
 */
import type {
  Balancing,
  ServeTactics,
  ServeType,
  ShotMixType,
  ShotType,
  Tactics,
} from "../balancing/balancing";
import type { Coordinate, CourtHalf, ServiceSide } from "../court/court";
import type { Handedness, Player } from "../player/player";
import { pickWeighted } from "../rng/draws";
import type { RngStream } from "../rng/rng";
import type { ShotSide } from "./arrival";
import { filterShotTypes, type ValuesPerShotType } from "./situation-filter";
import {
  rallyTarget,
  serveTarget,
  targetSideProbabilities,
  type Target,
  type TargetSide,
  type TargetSideProbabilities,
} from "./target-choice";

/** A player about to hit a rally shot. */
export type RallyShotSituation = {
  readonly player: Player;
  readonly courtHalf: CourtHalf;
  readonly shotSide: ShotSide;
  readonly arrivalQuality: number;
  readonly opponentHandedness: Handedness;
  readonly opponentPosition: Coordinate;
  /**
   * For the first shot after the serve with the risk of the return. Whether he runs to the
   * net is decided after the shot.
   */
  readonly tactics: Omit<Tactics["rally"], "netAttackPercentage">;
};

/** Shot type of a ball that is taken out of the air: a lob is smashed, every other is volleyed. */
export type AirShotType = Exclude<ShotType, ShotMixType>;

/** A player about to hit a ball out of the air. Its type is certain, so his skills do not count. */
export type AirShotSituation = Omit<RallyShotSituation, "player" | "shotSide" | "tactics"> & {
  readonly tactics: Pick<Tactics["rally"], "targetSide" | "risk">;
};

/** A player about to serve. */
export type ServeSituation = {
  readonly courtHalf: CourtHalf;
  readonly serviceSide: ServiceSide;
  readonly receiverHandedness: Handedness;
  readonly tactics: ServeTactics;
};

/** Chosen side and target with the intermediate values of the target choice (issue #108). */
type ChosenTarget = Target & {
  readonly targetSide: TargetSide;
  readonly targetSideProbabilities: TargetSideProbabilities;
};

/** Chosen rally shot with its intermediate values and the advanced stream. */
export type RallyShotChoice = ChosenTarget & {
  readonly shotType: ShotMixType;
  readonly valuesPerShotType: ValuesPerShotType;
  readonly rngStream: RngStream;
};

/** Volley or smash with its target and the advanced stream; the shot mix has no part in it. */
export type AirShotChoice = ChosenTarget & {
  readonly shotType: AirShotType;
  readonly rngStream: RngStream;
};

/** Chosen serve with its intermediate values and the advanced stream. */
export type ServeChoice = ChosenTarget & {
  readonly serveType: ServeType;
  readonly rngStream: RngStream;
};

/** Weights of both sides; only their ratio counts, so percentages work as well. */
type SideWeights = { readonly [S in TargetSide]: number };

function pickSide(rngStream: RngStream, sides: SideWeights) {
  return pickWeighted<TargetSide>(rngStream, [
    ["forehand", sides.forehand],
    ["backhand", sides.backhand],
  ]);
}

/** Chooses side and target point of a rally shot whose type is known. */
function chooseRallyTarget(
  shotType: ShotType,
  situation: AirShotSituation,
  rngStream: RngStream,
  balancing: Pick<Balancing, "targetChoice">,
): ChosenTarget & { readonly rngStream: RngStream } {
  const { courtHalf, arrivalQuality, tactics, opponentHandedness, opponentPosition } = situation;
  const probabilities = targetSideProbabilities(
    {
      targetSideMix: tactics.targetSide,
      opponentHalf: courtHalf === "lower" ? "upper" : "lower",
      opponentHandedness,
      opponentPosition,
    },
    balancing,
  );
  const side = pickSide(rngStream, probabilities);
  const target = rallyTarget(
    {
      shotType,
      risk: tactics.risk,
      arrivalQuality,
      targetSide: side.option,
      hitterHalf: courtHalf,
      opponentHandedness,
    },
    balancing,
  );
  return {
    ...target,
    targetSide: side.option,
    targetSideProbabilities: probabilities,
    rngStream: side.rngStream,
  };
}

/** Chooses side and target point of a volley or a smash. */
export function chooseAirShot(
  shotType: AirShotType,
  situation: AirShotSituation,
  rngStream: RngStream,
  balancing: Pick<Balancing, "targetChoice">,
): AirShotChoice {
  return {
    ...chooseRallyTarget(shotType, situation, rngStream, balancing),
    shotType,
  };
}

/** Chooses shot type, side and target point of a rally shot. */
export function chooseRallyShot(
  situation: RallyShotSituation,
  rngStream: RngStream,
  balancing: Pick<Balancing, "situationFilter" | "skill" | "targetChoice">,
): RallyShotChoice {
  const { player, shotSide, arrivalQuality, opponentPosition, tactics } = situation;

  const values = filterShotTypes(
    {
      player,
      shotSide,
      arrivalQuality,
      opponentDistanceFromNet: Math.abs(opponentPosition.y),
      shotMix: tactics.shotMix,
    },
    balancing,
  );
  const type = pickWeighted<ShotMixType>(rngStream, [
    ["power", values.power.probability],
    ["topspin", values.topspin.probability],
    ["slice", values.slice.probability],
    ["dropShot", values.dropShot.probability],
    ["lob", values.lob.probability],
  ]);

  const target = chooseRallyTarget(type.option, situation, type.rngStream, balancing);
  return { ...target, shotType: type.option, valuesPerShotType: values };
}

/** Chooses serve type, side and target point. Situation filter and open court do not apply. */
export function chooseServe(
  situation: ServeSituation,
  rngStream: RngStream,
  balancing: Pick<Balancing, "targetChoice">,
): ServeChoice {
  const { courtHalf, serviceSide, receiverHandedness, tactics } = situation;
  const { serveMix, targetSide } = tactics;
  const type = pickWeighted<ServeType>(rngStream, [
    ["power", serveMix.power],
    ["kick", serveMix.kick],
    ["slice", serveMix.slice],
  ]);
  const side = pickSide(type.rngStream, targetSide);
  const target = serveTarget(
    {
      risk: tactics.risk,
      serviceSide,
      targetSide: side.option,
      serverHalf: courtHalf,
      receiverHandedness,
    },
    balancing,
  );
  const total = targetSide.forehand + targetSide.backhand;
  return {
    ...target,
    serveType: type.option,
    targetSide: side.option,
    targetSideProbabilities: {
      forehand: targetSide.forehand / total,
      backhand: targetSide.backhand / total,
    },
    rngStream: side.rngStream,
  };
}
