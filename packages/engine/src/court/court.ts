/**
 * Court (Platz): dimensions, in and out, named areas.
 * See docs/design/02-punktsimulation.md ("Koordinatenmodell") and
 * docs/design/balancing.md ("Platz und Koordinaten").
 */

/**
 * A place on the court in whole decimeters. The origin is the middle of the net,
 * `y` grows upwards and `x` to the right as seen in the picture.
 */
export type Coordinate = { readonly x: number; readonly y: number };

/** Fixed half of the court: `lower` is `y < 0`, `upper` is `y > 0`. */
export type CourtHalf = "lower" | "upper";

/** Side from which a point is served: right (deuce) or left (advantage) of the server. */
export type ServiceSide = "deuce" | "advantage";

/** Where a ball ended up relative to the field it had to hit. A line ball counts as in. */
export type BounceResult = "in" | "lineBall" | "outClose" | "outFar" | "net";

/** Name of a bounce point as seen by the player who hit the ball, e.g. `deepLeft`. */
export type NamedArea =
  | `${"short" | "middle" | "deep"}${"Left" | "Center" | "Right"}`
  | Extract<BounceResult, "outClose" | "outFar" | "net">;

/**
 * Field a ball has to hit, as seen by the hitting player: `x` grows to his right,
 * `depth` is the distance from the net. That makes it the same for both halves.
 */
export type TargetField = {
  readonly minX: number;
  readonly maxX: number;
  readonly maxDepth: number;
};

// All values below are decided in the design and not balanced, so they are constants and
// not configuration (docs/architecture/code-conventions.md, §4). Unit: decimeters.

/** Distances of the lines and of the run-off edge from the center line and the net. */
export const COURT = {
  sidelineX: 41,
  serviceLineY: 64,
  baselineY: 119,
  runOffX: 78,
  runOffY: 183,
} as const;

const MAX_OUT_CLOSE = 5;
const MAX_SHORT_DEPTH = 40;
const MAX_MIDDLE_DEPTH = 85;
const MAX_CENTER_X = 14;

/** The whole singles court on the opponent's side: target of every rally shot. */
export const OPPONENT_FIELD: TargetField = {
  minX: -COURT.sidelineX,
  maxX: COURT.sidelineX,
  maxDepth: COURT.baselineY,
};

/** The service box diagonally opposite the server. */
export function serviceBox(side: ServiceSide): TargetField {
  return side === "deuce"
    ? { minX: -COURT.sidelineX, maxX: 0, maxDepth: COURT.serviceLineY }
    : { minX: 0, maxX: COURT.sidelineX, maxDepth: COURT.serviceLineY };
}

/** Converts a court coordinate to the view in which the hitting player stands at the bottom and hits upwards. */
function toHitterView(point: Coordinate, hitterHalf: CourtHalf): Coordinate {
  return hitterHalf === "lower" ? point : { x: -point.x, y: -point.y };
}

/**
 * Tells whether a ball hit from `hitterHalf` landed in `field`. A point on the hitter's
 * own side or on the net line did not cross the net (issue #161).
 */
export function bounceResult(
  bouncePoint: Coordinate,
  hitterHalf: CourtHalf,
  field: TargetField,
): BounceResult {
  const { x, y } = toHitterView(bouncePoint, hitterHalf);
  if (y <= 0) {
    return "net";
  }
  // Beyond two lines at once (at a corner) the larger distance counts (issue #163).
  const distanceOut = Math.max(field.minX - x, x - field.maxX, y - field.maxDepth);
  if (distanceOut > MAX_OUT_CLOSE) {
    return "outFar";
  }
  if (distanceOut > 0) {
    return "outClose";
  }
  return distanceOut === 0 ? "lineBall" : "in";
}

/** Names a bounce point for logs and statistics; calculations do not use the names. */
export function namedArea(
  bouncePoint: Coordinate,
  hitterHalf: CourtHalf,
  field: TargetField,
): NamedArea {
  const result = bounceResult(bouncePoint, hitterHalf, field);
  if (result !== "in" && result !== "lineBall") {
    return result;
  }
  const { x, y } = toHitterView(bouncePoint, hitterHalf);
  const depth = y <= MAX_SHORT_DEPTH ? "short" : y <= MAX_MIDDLE_DEPTH ? "middle" : "deep";
  const side = Math.abs(x) <= MAX_CENTER_X ? "Center" : x < 0 ? "Left" : "Right";
  return `${depth}${side}`;
}
