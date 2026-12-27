/**
 * The picture of a match in PixiJS (ADR 0006): court, players and ball from above. It only
 * draws scenes; which one is due is decided outside.
 */
// PixiJS otherwise generates code at runtime, which the Content Security Policy of the build
// forbids (ADR 0006, ADR 0019). Must be loaded before the first renderer is created.
import "pixi.js/unsafe-eval";
import { Application, Container, Graphics } from "pixi.js";
import { drawBall, drawBounceMarks, drawTrails } from "./ball-picture";
import { COLORS } from "./colors";
import { createCourtPicture, VIEW } from "./court-picture";
import { createPlayerFigure } from "./player-figure";
import type { Scene } from "./point-timeline";

/** Resolution of the picture; CSS scales it to the available space. */
const PIXELS_PER_DECIMETER = 5;

export type CourtView = {
  readonly canvas: HTMLCanvasElement;
  show(scene: Scene): void;
  destroy(): void;
};

/** Rejects if the browser cannot draw the picture. */
export async function createCourtView(): Promise<CourtView> {
  const app = new Application();
  await app.init({
    width: (VIEW.x + VIEW.x) * PIXELS_PER_DECIMETER,
    height: (VIEW.y + VIEW.y) * PIXELS_PER_DECIMETER,
    background: COLORS.courtOutside,
    antialias: true,
    preference: "webgl",
    autoStart: false,
  });

  const court = new Container();
  court.position.set(VIEW.x * PIXELS_PER_DECIMETER, VIEW.y * PIXELS_PER_DECIMETER);
  court.scale.set(PIXELS_PER_DECIMETER);
  const trails = new Graphics();
  const bounceMarks = new Graphics();
  const ball = new Graphics();
  const figures = {
    playerA: createPlayerFigure("playerA"),
    playerB: createPlayerFigure("playerB"),
  };
  court.addChild(
    createCourtPicture(),
    trails,
    figures.playerA.container,
    figures.playerB.container,
    // Above the players, or an out ball next to one of them could not be judged.
    bounceMarks,
    ball,
  );
  app.stage.addChild(court);

  return {
    canvas: app.canvas,
    show(scene) {
      drawTrails(trails, scene.trails);
      drawBounceMarks(bounceMarks, scene.bounceMarks);
      figures.playerA.show(scene.players.playerA);
      figures.playerB.show(scene.players.playerB);
      drawBall(ball, scene.ball);
      app.render();
    },
    destroy() {
      app.destroy({ removeView: true }, { children: true });
    },
  };
}
