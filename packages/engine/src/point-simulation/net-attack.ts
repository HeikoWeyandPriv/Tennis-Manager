/**
 * Net attack (Netzangriff): whether a player runs to the net after his own rally shot
 * instead of recovering to the baseline. He decides anew after every shot.
 * See docs/design/02-punktsimulation.md ("Netzangriff").
 */
import type { Balancing } from "../balancing/balancing";
import { nextFloat, type RngStream } from "../rng/rng";
import { logistic, transitionShare } from "./curves";

const FULL_PERCENTAGE = 100;

/** A player who has just hit a rally shot. */
export type NetAttackSituation = {
  /** Frequency of net attacks from his tactics, in percent. */
  readonly netAttackPercentage: number;
  /** How well he reached the ball he has just hit. */
  readonly arrivalQuality: number;
  /** Where he stood when he hit it, in decimeters. */
  readonly distanceFromNet: number;
};

/**
 * Probability from 0 to 1. Tactics and arrival quality give the basic chance; the closer he
 * already is to the net, the more of the rest is added, because the way back gets too long.
 */
export function netAttackProbability(
  { netAttackPercentage, arrivalQuality, distanceFromNet }: NetAttackSituation,
  { netAttack }: Pick<Balancing, "netAttack">,
): number {
  const basicChance =
    (netAttackPercentage / FULL_PERCENTAGE) *
    logistic(arrivalQuality, netAttack.arrivalQualityCurve);
  const closeness = transitionShare(distanceFromNet, netAttack.closeness);
  return basicChance + (1 - basicChance) * closeness;
}

/** Decides with exactly one draw, so that the values never shift the draws after it (ADR 0016). */
export function drawNetAttack(
  situation: NetAttackSituation,
  rngStream: RngStream,
  balancing: Pick<Balancing, "netAttack">,
): { readonly isNetAttack: boolean; readonly rngStream: RngStream } {
  const draw = nextFloat(rngStream);
  return {
    isNetAttack: draw.value < netAttackProbability(situation, balancing),
    rngStream: draw.rngStream,
  };
}
