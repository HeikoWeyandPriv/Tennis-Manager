/**
 * Situation filter (Situationsfilter): how likely each shot type is in a situation.
 * See docs/design/02-punktsimulation.md ("Situationsfilter"). No randomness in here.
 */
import type { Balancing, ShotMixType, Tactics } from "../balancing/balancing";
import { COURT } from "../court/court";
import type { Player } from "../player/player";
import type { ShotSide } from "./arrival";
import { logistic } from "./curves";
import { rallySkill } from "./shot-skill";

/** What the filter looks at. */
export type FilterSituation = {
  readonly player: Player;
  readonly shotSide: ShotSide;
  readonly arrivalQuality: number;
  /** Distance of the opponent from the net in decimeters. */
  readonly opponentDistanceFromNet: number;
  readonly shotMix: Tactics["rally"]["shotMix"];
};

/** Intermediate values of the shot choice for one shot type (issue #108). */
export type ShotTypeValues = {
  /** Whole percentage from the tactics. */
  readonly shotMixPercentage: number;
  readonly personalShotDemand: number;
  readonly feasibility: number;
  readonly suitability: number;
  /** Probability of this shot type; all five add up to 1. */
  readonly probability: number;
};

/** Values of all shot types of the shot mix. */
export type ValuesPerShotType = { readonly [T in ShotMixType]: ShotTypeValues };

function forEachShotType<V>(value: (shotType: ShotMixType) => V): {
  readonly [T in ShotMixType]: V;
} {
  return {
    power: value("power"),
    topspin: value("topspin"),
    slice: value("slice"),
    dropShot: value("dropShot"),
    lob: value("lob"),
  };
}

function sumOf(values: { readonly [T in ShotMixType]: number }): number {
  return values.power + values.topspin + values.slice + values.dropShot + values.lob;
}

/** How well a shot type fits the position of the opponent; 1 at the baseline. */
export function suitability(
  shotType: ShotMixType,
  opponentDistanceFromNet: number,
  balancing: Pick<Balancing, "situationFilter">,
): number {
  const { dropShotDistanceScale, lobAndPowerAtNet } = balancing.situationFilter.suitability;
  switch (shotType) {
    case "dropShot":
      return Math.exp((opponentDistanceFromNet - COURT.baselineY) / dropShotDistanceScale);
    case "lob":
    case "power": {
      const closeness = Math.max(0, 1 - opponentDistanceFromNet / COURT.baselineY);
      return 1 + (lobAndPowerAtNet - 1) * closeness;
    }
    case "topspin":
    case "slice":
      return 1;
  }
}

/** Probabilities of all shot types: shot mix × feasibility × suitability, scaled to 1. */
export function filterShotTypes(
  situation: FilterSituation,
  balancing: Pick<Balancing, "situationFilter" | "skill">,
): ValuesPerShotType {
  const { player, shotSide, arrivalQuality, opponentDistanceFromNet, shotMix } = situation;
  const { shotDemand, feasibilityCurveWidth } = balancing.situationFilter;

  const skills = forEachShotType((type) => rallySkill(player, shotSide, type, balancing));
  const ownAverage = sumOf(skills) / Object.keys(skills).length;
  const values = forEachShotType((type) => {
    // Relative to the player: what he does best, he also plays after a worse arrival.
    const personalShotDemand = shotDemand[type] - (skills[type] - ownAverage);
    return {
      shotMixPercentage: shotMix[type],
      personalShotDemand,
      feasibility: logistic(arrivalQuality, {
        center: personalShotDemand,
        width: feasibilityCurveWidth,
      }),
      suitability: suitability(type, opponentDistanceFromNet, balancing),
    };
  });
  const weights = forEachShotType((type) => {
    const value = values[type];
    return value.shotMixPercentage * value.feasibility * value.suitability;
  });
  const total = sumOf(weights);
  return forEachShotType((type) => ({ ...values[type], probability: weights[type] / total }));
}
