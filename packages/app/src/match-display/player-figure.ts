/**
 * Figure of a player from above, after docs/design/mockups/01-spielerfigur.svg. Drawn once
 * in the units of the mockup; only the racket arm is redrawn when it swings.
 */
import type { PlayerId } from "@tennis-manager/engine";
import { Container, Graphics } from "pixi.js";
import { COLORS, PLAYER_COLORS } from "./colors";
import { SIZE } from "./display-values";
import type { PlayerScene } from "./point-timeline";
import { racketAngle } from "./swing-angle";

const OUTLINE = { width: 3, color: COLORS.outline } as const;
const THIN_OUTLINE = { width: 2.5, color: COLORS.outline } as const;
const FOOT = { x: 10, y: -20, radiusX: 6.5, radiusY: 11 } as const;
const BODY = { y: 2, radiusX: 31, radiusY: 17 } as const;
const HEAD = { radius: 14.5, earX: 14, earY: 1, earRadius: 3.4 } as const;
const CAP = { x: 12, y: -9, peakY: -32 } as const;
const HAND_RADIUS = 5.5;
const FREE_ARM = { shoulderX: -27, shoulderY: 2, handX: -30, handY: -14 } as const;
const ARM = { shoulderX: 27, shoulderY: 2, outlineWidth: 16, width: 10 } as const;
/** Distances from the middle of the body along the direction of the racket. */
const RACKET = {
  hand: 32,
  neck: 41,
  head: 52,
  radiusAlong: 16,
  radiusAcross: 11,
  outlineWidth: 9,
  width: 4,
  stringsOpacity: 0.9,
} as const;
const CAP_JOIN = "round";

type Point = { readonly x: number; readonly y: number };

function limb(graphics: Graphics, from: Point, to: Point, color: string): void {
  for (const stroke of [
    { width: ARM.outlineWidth, color: COLORS.outline },
    { width: ARM.width, color },
  ]) {
    graphics
      .moveTo(from.x, from.y)
      .lineTo(to.x, to.y)
      .stroke({ ...stroke, cap: CAP_JOIN });
  }
}

function drawBody(shirt: string): Graphics {
  const body = new Graphics();
  for (const side of [-1, 1]) {
    body
      .ellipse(side * FOOT.x, FOOT.y, FOOT.radiusX, FOOT.radiusY)
      .fill(COLORS.shoe)
      .stroke(OUTLINE);
  }
  body.ellipse(0, BODY.y, BODY.radiusX, BODY.radiusY).fill(shirt).stroke(OUTLINE);
  const { shoulderX, shoulderY, handX, handY } = FREE_ARM;
  limb(body, { x: shoulderX, y: shoulderY }, { x: handX, y: handY }, shirt);
  return body.circle(handX, handY, HAND_RADIUS).fill(COLORS.skin).stroke(OUTLINE);
}

function drawHead(shirt: string, hair: string): Graphics {
  const head = new Graphics();
  for (const side of [-1, 1]) {
    head
      .circle(side * HEAD.earX, HEAD.earY, HEAD.earRadius)
      .fill(COLORS.skin)
      .stroke(THIN_OUTLINE);
  }
  return head
    .circle(0, 0, HEAD.radius)
    .fill(hair)
    .stroke(OUTLINE)
    .moveTo(-CAP.x, CAP.y)
    .quadraticCurveTo(0, CAP.peakY, CAP.x, CAP.y)
    .closePath()
    .fill(shirt)
    .stroke(OUTLINE);
}

function drawRacketArm(arm: Graphics, racketHead: Graphics, angle: number, shirt: string): void {
  const along = (distance: number): Point => ({
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance,
  });
  const hand = along(RACKET.hand);
  const neck = along(RACKET.neck);
  arm.clear();
  limb(arm, { x: ARM.shoulderX, y: ARM.shoulderY }, hand, shirt);
  for (const stroke of [
    { width: RACKET.outlineWidth, color: COLORS.outline },
    { width: RACKET.width, color: COLORS.racketHandle },
  ]) {
    arm
      .moveTo(hand.x, hand.y)
      .lineTo(neck.x, neck.y)
      .stroke({ ...stroke, cap: CAP_JOIN });
  }
  arm.circle(hand.x, hand.y, HAND_RADIUS).fill(COLORS.skin).stroke(OUTLINE);
  const head = along(RACKET.head);
  racketHead.position.set(head.x, head.y);
  racketHead.rotation = angle;
}

/** A figure that can be placed on the court; `show` moves it. */
export type PlayerFigure = {
  readonly container: Container;
  show(scene: PlayerScene): void;
};

export function createPlayerFigure(player: PlayerId): PlayerFigure {
  const { shirt, hair } = PLAYER_COLORS[player];
  const arm = new Graphics();
  const racketHead = new Graphics()
    .ellipse(0, 0, RACKET.radiusAlong, RACKET.radiusAcross)
    .fill({ color: COLORS.racketStrings, alpha: RACKET.stringsOpacity })
    .stroke(OUTLINE);
  const container = new Container();
  container.addChild(drawBody(shirt), arm, racketHead, drawHead(shirt, hair));
  return {
    container,
    show({ position, courtHalf, handedness, swing }) {
      // The picture counts y downwards, the court upwards.
      container.position.set(position.x, -position.y);
      // Both players look at the net; the figure is drawn looking up.
      container.rotation = courtHalf === "lower" ? 0 : Math.PI;
      container.scale.set(
        handedness === "right" ? SIZE.figureUnit : -SIZE.figureUnit,
        SIZE.figureUnit,
      );
      drawRacketArm(arm, racketHead, racketAngle(swing), shirt);
    },
  };
}
