/** Draws the ball with its shadow, the trails and the bounce marks. */
import type { Graphics } from "pixi.js";
import type { BallPosition } from "./ball-path";
import { COLORS, TRAIL_COLORS } from "./colors";
import { SIZE } from "./display-values";
import type { BounceMarkScene, TrailScene } from "./point-timeline";

const OUTLINE_WIDTH = 0.8;
const TRAIL_OUTLINE = 1.2;
const SHADOW = { opacity: 0.25, distance: 5 } as const;
const MARK = { fillOpacity: 0.6, crossShare: 0.5 } as const;

export function drawTrails(graphics: Graphics, trails: readonly TrailScene[]): void {
  graphics.clear();
  for (const { points, shotType, opacity } of trails) {
    for (const stroke of [
      { width: SIZE.trailWidth + TRAIL_OUTLINE, color: COLORS.outline },
      { width: SIZE.trailWidth, color: TRAIL_COLORS[shotType] },
    ]) {
      for (const [index, { x, y }] of points.entries()) {
        if (index === 0) {
          graphics.moveTo(x, -y);
        } else {
          graphics.lineTo(x, -y);
        }
      }
      graphics.stroke({ ...stroke, alpha: opacity, cap: "round", join: "round" });
    }
  }
}

export function drawBounceMarks(graphics: Graphics, marks: readonly BounceMarkScene[]): void {
  graphics.clear();
  const radius = SIZE.bounceMarkRadius;
  const cross = radius * MARK.crossShare;
  for (const { position, opacity } of marks) {
    const [x, y] = [position.x, -position.y];
    const stroke = { width: OUTLINE_WIDTH, color: COLORS.outline, alpha: opacity };
    graphics
      .circle(x, y, radius)
      .fill({ color: COLORS.line, alpha: opacity * MARK.fillOpacity })
      .stroke(stroke)
      .moveTo(x - cross, y - cross)
      .lineTo(x + cross, y + cross)
      .moveTo(x - cross, y + cross)
      .lineTo(x + cross, y - cross)
      .stroke(stroke);
  }
}

/** The higher the ball, the larger it is and the farther away its shadow. */
export function drawBall(graphics: Graphics, { position, height }: BallPosition): void {
  const [x, y] = [position.x, -position.y];
  graphics
    .clear()
    .circle(x + SHADOW.distance * height, y + SHADOW.distance * height, SIZE.ballRadius)
    .fill({ color: COLORS.shadow, alpha: SHADOW.opacity })
    .circle(x, y, SIZE.ballRadius * (1 + height))
    .fill(COLORS.ball)
    .stroke({ width: OUTLINE_WIDTH, color: COLORS.outline });
}
