/**
 * Target choice (Zielwahl): side probabilities and target points for rally shots and serves.
 * See docs/design/02-punktsimulation.md ("Zielwahl", "Zielwahl beim Aufschlag").
 * No randomness in here: the same situation and side always give the same target point.
 */
import type { Balancing, ShotType, SpanWithMiddle, TargetSideMix } from "../balancing/balancing";
import {
  COURT,
  serviceBox,
  toCourtPoint,
  toPlayerView,
  type Coordinate,
  type CourtHalf,
  type ServiceSide,
} from "../court/court";
import type { Handedness } from "../player/player";
import { FULL_PERCENTAGE, smoothTransition, valueAtShareWithMiddle } from "./curves";

/** Side of the opponent's field, named after his forehand or backhand when he stands central. */
export type TargetSide = "forehand" | "backhand";

/** Probabilities of both target sides; they add up to 1. */
export type TargetSideProbabilities = { readonly [S in TargetSide]: number };

/** Target point with the line margin it was calculated from, in decimeters. */
export type Target = { readonly lineMargin: number; readonly targetPoint: Coordinate };

/** What the side of a rally shot depends on. */
export type TargetSideSituation = {
  readonly targetSideMix: TargetSideMix;
  readonly opponentHalf: CourtHalf;
  readonly opponentHandedness: Handedness;
  readonly opponentPosition: Coordinate;
};

/** What the target point of a rally shot depends on, once its side is known. */
export type RallyTargetSituation = {
  readonly shotType: ShotType;
  readonly risk: number;
  readonly arrivalQuality: number;
  readonly targetSide: TargetSide;
  readonly hitterHalf: CourtHalf;
  readonly opponentHandedness: Handedness;
};

/** What the target point of a serve depends on, once its side is known. */
export type ServeTargetSituation = {
  readonly risk: number;
  readonly serviceSide: ServiceSide;
  readonly targetSide: TargetSide;
  readonly serverHalf: CourtHalf;
  readonly receiverHandedness: Handedness;
};

/**
 * Probabilities of both sides: the tactics weighted with the open court. The weight ratio of
 * the free side grows steadily with the distance of the opponent from the center line until
 * he stands at the sideline (issue #165).
 */
export function targetSideProbabilities(
  situation: TargetSideSituation,
  balancing: Pick<Balancing, "targetChoice">,
): TargetSideProbabilities {
  const { targetSideMix, opponentHalf, opponentHandedness, opponentPosition } = situation;
  const { openCourtMaxProbability } = balancing.targetChoice;
  const toHisRight = toPlayerView(opponentPosition, opponentHalf).x;
  const toHisForehand = opponentHandedness === "right" ? toHisRight : -toHisRight;
  const distanceShare = Math.min(1, Math.abs(toHisForehand) / COURT.sidelineX);
  const freeWeight = openCourtMaxProbability ** distanceShare;
  const coveredWeight = (1 - openCourtMaxProbability) ** distanceShare;

  const forehand = targetSideMix.forehand * (toHisForehand > 0 ? coveredWeight : freeWeight);
  const backhand = targetSideMix.backhand * (toHisForehand > 0 ? freeWeight : coveredWeight);
  const total = forehand + backhand;
  return { forehand: forehand / total, backhand: backhand / total };
}

/** Whether a target side lies on the left of the hitting player, who faces the opponent. */
function isOnHittersLeft(targetSide: TargetSide, opponentHandedness: Handedness): boolean {
  return (targetSide === "forehand") === (opponentHandedness === "right");
}

/** The higher the risk, the closer to the lines; at 100 the target lies on them (issue #215). */
function lineMarginAt(risk: number, lineMargin: SpanWithMiddle): number {
  return valueAtShareWithMiddle(lineMargin, risk / FULL_PERCENTAGE);
}

/** Target of a rally shot, between the safe and the tactical target. */
export function rallyTarget(
  situation: RallyTargetSituation,
  balancing: Pick<Balancing, "targetChoice">,
): Target {
  const { shotType, risk, arrivalQuality, targetSide, hitterHalf, opponentHandedness } = situation;
  const { targetChoice } = balancing;
  const lineMargin = lineMarginAt(risk, targetChoice.lineMargin.rally);

  const safeDepth = targetChoice.safeTargetDepth[shotType];
  const tacticalDepth =
    shotType === "dropShot" ? targetChoice.dropShotTacticalDepth : COURT.baselineY - lineMargin;
  const depthShare = smoothTransition(arrivalQuality, targetChoice.depthTransition);
  const y = safeDepth + (tacticalDepth - safeDepth) * depthShare;

  // The safe target is the center line, so only the tactical one has a side.
  const sideShare = smoothTransition(arrivalQuality, targetChoice.sideTransition);
  const distanceFromCenter = (COURT.sidelineX - lineMargin) * sideShare;
  const x = isOnHittersLeft(targetSide, opponentHandedness)
    ? -distanceFromCenter
    : distanceFromCenter;
  return { lineMargin, targetPoint: toCourtPoint(toPlayerView({ x, y }, hitterHalf)) };
}

/**
 * Target of a serve: wide or down the middle of the service box, whichever is on the target
 * side. The arrival quality of a server is always best, so there is no safe target.
 */
export function serveTarget(
  situation: ServeTargetSituation,
  balancing: Pick<Balancing, "targetChoice">,
): Target {
  const { risk, serviceSide, targetSide, serverHalf, receiverHandedness } = situation;
  const lineMargin = lineMarginAt(risk, balancing.targetChoice.lineMargin.serve);
  const box = serviceBox(serviceSide);
  const x = isOnHittersLeft(targetSide, receiverHandedness)
    ? box.minX + lineMargin
    : box.maxX - lineMargin;
  const y = box.maxDepth - lineMargin;
  return { lineMargin, targetPoint: toCourtPoint(toPlayerView({ x, y }, serverHalf)) };
}
