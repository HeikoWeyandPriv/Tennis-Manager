/**
 * Shapes in which an input changes a result.
 * See docs/design/02-punktsimulation.md ("Rechenmodell", "Zielwahl").
 */
import type { Curve, Span, SpanWithMiddle, Transition } from "../balancing/balancing";

/**
 * Attributes, risk, arrival quality and frequencies are percentages of this value; only a
 * serve skill may be higher (issue #163).
 */
export const FULL_PERCENTAGE = 100;

/** Value of a span at a share from 0 (lowest input) to 1 (highest input), linear. */
export function valueAtShare(span: Span, share: number): number {
  return span.atLowest + (span.atHighest - span.atLowest) * share;
}

const MIDDLE_SHARE = 0.5;

/** Value of a span with a middle at a share from 0 to 1, linear on both sides of the middle. */
export function valueAtShareWithMiddle(span: SpanWithMiddle, share: number): number {
  const { atLowest, atMiddle, atHighest } = span;
  return share <= MIDDLE_SHARE
    ? valueAtShare({ atLowest, atHighest: atMiddle }, share / MIDDLE_SHARE)
    : valueAtShare({ atLowest: atMiddle, atHighest }, (share - MIDDLE_SHARE) / (1 - MIDDLE_SHARE));
}

/** Logistic curve: rises from 0 to 1 and is 0.5 at the center (issue #161). */
export function logistic(input: number, { center, width }: Curve): number {
  return 1 / (1 + Math.exp(-(input - center) / width));
}

// Coefficients of the S-curve 3t² − 2t³; they define its shape and are not balanced.
const S_CURVE_SQUARE = 3;
const S_CURVE_CUBE = 2;

/** How far the input has moved from start to end: 0 up to the start, 1 from the end, linear. */
export function transitionShare(input: number, { from, to }: Transition): number {
  return Math.min(1, Math.max(0, (input - from) / (to - from)));
}

/** S-curve 3t² − 2t³: 0 up to the start, 1 from the end, without a kink (issue #161). */
export function smoothTransition(input: number, transition: Transition): number {
  const t = transitionShare(input, transition);
  return t * t * (S_CURVE_SQUARE - S_CURVE_CUBE * t);
}
