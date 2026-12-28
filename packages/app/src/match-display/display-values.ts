/**
 * Times and sizes of the match display. They only shape the picture and never the result of
 * a match, so they live here and not in `config/` (issue #189). Seconds at normal speed,
 * decimeters on the court. See docs/design/06-darstellung.md.
 */
import type { ShotType } from "@tennis-manager/engine";

/** How long both players stand ready before every serve (docs/design/balancing.md, "Animationstempo"). */
export const READY_TIME = 1;

/** How long the final picture of a point stays before the next one (Schlussbild). */
export const FINAL_PICTURE_TIME = 2;

/** The final picture of the last point stays free for a moment before the final score covers it. */
export const LAST_FINAL_PICTURE_TIME = 1;

/** How long the notice for a changeover or a set break stays, unless it is skipped. */
export const BREAK_NOTICE_TIME = 4;

/** Speed of the picture while fast-forwarding; also applies to final pictures and notices. */
export const FAST_FORWARD_SPEED = 4;

/** How the ball rolls on after the point; the only thing the display adds (ADR 0003). */
export const ROLL_OUT = { duration: 0.8, distance: 40 } as const;

/**
 * How long trail and bounce mark of a shot fade once its flight is over. After a faulty serve
 * they fade within `READY_TIME` instead, so the second serve starts with a clean court.
 */
export const TRAIL_FADE_TIME = 1.5;

/** Seconds of a swing before and after the ball is hit. */
export const SWING = { backAt: -0.12, startAt: -0.25, forwardAt: 0.15, endAt: 0.4 } as const;

/**
 * Directions of the racket in degrees: 0 is to the right of a right-handed player, negative
 * values turn towards the net. A rally ball is level with him when he hits it, a serve is
 * hit in front of him.
 */
export const SWING_DEGREES = {
  resting: -55,
  forehand: { back: 50, hit: 0, forward: -110 },
  backhand: { back: -230, hit: -180, forward: -70 },
  serve: { back: 60, hit: -90, forward: -150 },
} as const;

/**
 * Height of the ball, shown as its size: 0 on the ground, 1 doubles the radius. The engine
 * knows no height, so every shot type has a fixed profile (issue #189).
 */
export const BALL_HEIGHT = {
  /** When a ball is hit in the rally, or passes a player who misses it. */
  contact: 0.3,
  serveContact: 0.9,
  /** Where a net ball gets stuck. */
  net: 0.15,
  /** Extra height in the middle of the flight, on top of the way down to the bounce. */
  serveArc: 0.1,
  arc: {
    power: 0.3,
    topspin: 0.8,
    slice: 0.35,
    dropShot: 0.6,
    lob: 1.8,
    volley: 0.2,
    smash: 0.1,
  } satisfies {
    readonly [T in ShotType]: number;
  },
} as const;

/** Sizes in decimeters; ball and players are larger than life to stay readable. */
export const SIZE = {
  ballRadius: 1.7,
  trailWidth: 1.6,
  bounceMarkRadius: 3,
  /** Decimeters per unit of the figure in docs/design/mockups/01-spielerfigur.svg. */
  figureUnit: 0.16,
  /** Visible area around the run-off. */
  margin: 10,
  netOverhang: 9,
} as const;
