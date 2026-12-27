/**
 * Movement of a player: reaction, running and recovery, without acceleration.
 * See docs/design/02-punktsimulation.md ("Ankunft", "Übergabe").
 */
import type { Balancing, Span } from "../balancing/balancing";
import {
  DECIMETERS_PER_METER,
  distanceBetween,
  toCourtPoint,
  toPlayerView,
  type Coordinate,
  type CourtHalf,
} from "../court/court";
import { centimetersAbove, MAX_ATTRIBUTE, MIN_ATTRIBUTE, type Player } from "../player/player";
import { valueAtShare } from "./curves";

/** Changes linearly from the lowest to the highest attribute value (issue #161). */
function valueAtAttribute(span: Span, attribute: number): number {
  const share = (attribute - MIN_ATTRIBUTE) / (MAX_ATTRIBUTE - MIN_ATTRIBUTE);
  return valueAtShare(span, share);
}

/** Seconds between the opponent's shot and the first step. */
export function reactionTime(player: Player, balancing: Pick<Balancing, "movement">): number {
  return valueAtAttribute(balancing.movement.reactionTime, player.innate.gameIntelligence);
}

/** Running speed in meters per second; very tall players are slower (issue #110). */
export function runningSpeed(
  player: Player,
  balancing: Pick<Balancing, "movement" | "tallPlayer">,
): number {
  const { fromHeightCm, runningSpeedLossPerCm } = balancing.tallPlayer;
  const extraHeight = centimetersAbove(player, fromHeightCm);
  const speed = valueAtAttribute(balancing.movement.runningSpeed, player.physical.quickness);
  return speed * (1 - extraHeight * runningSpeedLossPerCm);
}

/** Distance in decimeters a player covers in the given seconds. */
export function runningDistance(speed: number, seconds: number): number {
  return speed * Math.max(0, seconds) * DECIMETERS_PER_METER;
}

/** Point reached on the straight way from `from` to `to` after `distance`, not rounded. */
export function moveTowards(from: Coordinate, to: Coordinate, distance: number): Coordinate {
  const fullDistance = distanceBetween(from, to);
  if (distance >= fullDistance) {
    return to;
  }
  const share = distance / fullDistance;
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
}

/**
 * Way of a player (Laufweg) while the ball of one shot is in the air: he stands at `from`,
 * runs straight to `to` between the two times and stands there afterwards. Seconds from the
 * shot; a player who does not move has the same place twice and both times 0 (ADR 0012).
 */
export type PlayerMovement = {
  readonly from: Coordinate;
  readonly to: Coordinate;
  readonly startTime: number;
  readonly endTime: number;
};

/** The movement of a player who stays where he is. */
export function standingStill(position: Coordinate): PlayerMovement {
  return { from: position, to: position, startTime: 0, endTime: 0 };
}

/** A run with constant speed that ends at the latest when the ball arrives. */
type Run = {
  readonly from: Coordinate;
  /** Already rounded to whole decimeters. */
  readonly to: Coordinate;
  readonly startTime: number;
  /** Way in decimeters before rounding. */
  readonly distance: number;
  /** Meters per second. */
  readonly speed: number;
  readonly flightTime: number;
};

/** Turns a run into a movement; a run too short to leave the place counts as standing. */
export function movementOfRun(run: Run): PlayerMovement {
  const { from, to, startTime, distance, speed, flightTime } = run;
  if (from.x === to.x && from.y === to.y) {
    return standingStill(from);
  }
  const endTime = Math.min(flightTime, startTime + distance / runningDistance(speed, 1));
  return { from, to, startTime, endTime };
}

/** A player after his own shot, until the opponent hits the ball. */
export type AfterShotSituation = {
  readonly player: Player;
  readonly courtHalf: CourtHalf;
  /** Where he stood when he hit the ball. */
  readonly position: Coordinate;
  readonly ownShot: "rally" | "serve";
  /** He runs to the net position instead of the recovery position. */
  readonly isNetAttack: boolean;
  /** Seconds between his shot and the shot of the opponent. */
  readonly timeUntilOpponentHits: number;
};

/**
 * How a player moves until the opponent hits the ball: after the follow-through he runs
 * towards the recovery position, or in a net attack towards the net position, and stops
 * there at the latest.
 */
export function movementAfterShot(
  situation: AfterShotSituation,
  balancing: Pick<Balancing, "movement" | "positions" | "tallPlayer">,
): PlayerMovement {
  const { player, courtHalf, position, ownShot, isNetAttack, timeUntilOpponentHits } = situation;
  const { distanceFromCenter, distanceFromNet } =
    balancing.positions[isNetAttack ? "net" : "recovery"];
  const destination = toPlayerView({ x: distanceFromCenter, y: -distanceFromNet }, courtHalf);
  const startTime = balancing.movement.followThrough[ownShot];
  const speed = runningSpeed(player, balancing);
  const distance = Math.min(
    distanceBetween(position, destination),
    runningDistance(speed, timeUntilOpponentHits - startTime),
  );
  return movementOfRun({
    from: position,
    to: toCourtPoint(moveTowards(position, destination, distance)),
    startTime,
    distance,
    speed,
    flightTime: timeUntilOpponentHits,
  });
}
