import { playNextPoint, startNeutralMatch, type PlayedPoint } from "./played-point";

/** All points of a neutral match as the engine plays them, for tests that compare with it. */
export function playMatch(seed: number): [PlayedPoint, ...PlayedPoint[]] {
  let point = playNextPoint(startNeutralMatch(seed));
  const points: [PlayedPoint, ...PlayedPoint[]] = [point];
  while (point.matchWinningPlayer === null) {
    point = playNextPoint(point.state);
    points.push(point);
  }
  return points;
}
