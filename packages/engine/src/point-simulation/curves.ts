/**
 * Shapes in which an input changes a result.
 * See docs/design/02-punktsimulation.md ("Rechenmodell", "Zielwahl").
 */
import type { Curve, Span, Transition } from "../balancing/balancing";

/** Value of a span at a share from 0 (lowest input) to 1 (highest input), linear. */
export function valueAtShare(span: Span, share: number): number {
  return span.atLowest + (span.atHighest - span.atLowest) * share;
}

/** Logistic curve: rises from 0 to 1 and is 0.5 at the center (issue #161). */
export function logistic(input: number, { center, width }: Curve): number {
  return 1 / (1 + Math.exp(-(input - center) / width));
}

// Coefficients of the S-curve 3t² − 2t³; they define its shape and are not balanced.
const S_CURVE_SQUARE = 3;
const S_CURVE_CUBE = 2;

/** S-curve 3t² − 2t³: 0 up to the start, 1 from the end, without a kink (issue #161). */
export function smoothTransition(input: number, { from, to }: Transition): number {
  const t = Math.min(1, Math.max(0, (input - from) / (to - from)));
  return t * t * (S_CURVE_SQUARE - S_CURVE_CUBE * t);
}
