/**
 * Direction in which the racket points during a swing, seen from above for a right-handed
 * player who looks up: 0 is to his right, negative angles turn towards the net.
 */
import { SWING, SWING_DEGREES } from "./display-values";
import type { Swing } from "./point-timeline";

const HALF_TURN_DEGREES = 180;

function degreesAt({ kind, time }: Swing): number {
  const { resting } = SWING_DEGREES;
  const { back, hit, forward } = SWING_DEGREES[kind];
  const steps = [
    { at: SWING.startAt, degrees: resting },
    { at: SWING.backAt, degrees: back },
    { at: 0, degrees: hit },
    { at: SWING.forwardAt, degrees: forward },
    { at: SWING.endAt, degrees: resting },
  ];
  for (const [index, step] of steps.entries()) {
    const next = steps[index + 1];
    if (next !== undefined && time >= step.at && time < next.at) {
      const share = (time - step.at) / (next.at - step.at);
      return step.degrees + (next.degrees - step.degrees) * share;
    }
  }
  return resting;
}

/** Angle in radians. The racket goes back, through the ball, forward and to rest again. */
export function racketAngle(swing: Swing | null): number {
  const degrees = swing === null ? SWING_DEGREES.resting : degreesAt(swing);
  return (degrees / HALF_TURN_DEGREES) * Math.PI;
}
