/** Draws the court with its lines and the net (docs/design/mockups/02-belaege.svg, hard court). */
import { COURT } from "@tennis-manager/engine";
import { Graphics } from "pixi.js";
import { COLORS } from "./colors";
import { SIZE } from "./display-values";

const LINE = { width: 1, color: COLORS.line } as const;
const NET = { outlineWidth: 2.4, width: 0.9, postRadius: 1.8, postOutline: 1 } as const;
const CENTER_MARK_LENGTH = 3;

/** Half of the visible width and height, in decimeters from the middle of the net. */
export const VIEW = { x: COURT.runOffX + SIZE.margin, y: COURT.runOffY + SIZE.margin } as const;

/** Rectangle around the middle of the net. */
function centered(halfWidth: number, halfHeight: number): [number, number, number, number] {
  return [-halfWidth, -halfHeight, halfWidth + halfWidth, halfHeight + halfHeight];
}

export function createCourtPicture(): Graphics {
  const { sidelineX, doublesSidelineX, serviceLineY, baselineY } = COURT;
  const picture = new Graphics()
    .rect(...centered(VIEW.x, VIEW.y))
    .fill(COLORS.courtOutside)
    .rect(...centered(doublesSidelineX, baselineY))
    .fill(COLORS.courtInside)
    .rect(...centered(doublesSidelineX, baselineY))
    .stroke(LINE)
    .rect(...centered(sidelineX, baselineY))
    .stroke(LINE);
  for (const half of [-1, 1]) {
    picture
      .moveTo(-sidelineX, half * serviceLineY)
      .lineTo(sidelineX, half * serviceLineY)
      .moveTo(0, half * baselineY)
      .lineTo(0, half * (baselineY - CENTER_MARK_LENGTH));
  }
  picture.moveTo(0, -serviceLineY).lineTo(0, serviceLineY).stroke(LINE);

  const netEnd = doublesSidelineX + SIZE.netOverhang;
  picture
    .moveTo(-netEnd, 0)
    .lineTo(netEnd, 0)
    .stroke({ width: NET.outlineWidth, color: COLORS.outline })
    .moveTo(-netEnd, 0)
    .lineTo(netEnd, 0)
    .stroke({ width: NET.width, color: COLORS.line });
  for (const x of [-netEnd, netEnd]) {
    picture
      .circle(x, 0, NET.postRadius)
      .fill(COLORS.line)
      .stroke({ width: NET.postOutline, color: COLORS.outline });
  }
  return picture;
}
