import { useEffect, useRef, useState } from "react";
import { createCourtView, type CourtView } from "./court-view";
import type { MatchPlayback } from "./match-playback";
import type { MatchStore } from "./match-store";
import { sceneAt } from "./point-timeline";

const MILLISECONDS_PER_SECOND = 1000;
/** After a longer gap, e.g. in a hidden tab, the picture goes on instead of jumping ahead. */
const MAX_FRAME_TIME = 0.1;

type MatchCanvasProps = {
  readonly store: MatchStore;
  /** Called once if the browser cannot draw the court; the message is shown here. */
  readonly onUnavailable: () => void;
};

/** Draws what the playback shows right now; every stage after the rally keeps its last picture. */
function showPlayback(view: CourtView, { point, stage }: MatchPlayback): void {
  if (point === null) {
    return;
  }
  const { timeline } = point;
  const time =
    stage.kind === "rally" ? stage.time : stage.kind === "startScreen" ? 0 : timeline.duration;
  view.show(sceneAt(timeline, time));
}

/** Shows the court and lets the time of the match pass with every frame. */
export function MatchCanvas({ store, onUnavailable }: MatchCanvasProps) {
  const host = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<CourtView | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let isActive = true;
    let created: CourtView | null = null;
    createCourtView().then(
      (courtView) => {
        if (!isActive) {
          courtView.destroy();
          return;
        }
        created = courtView;
        host.current?.append(courtView.canvas);
        setView(courtView);
      },
      (cause: unknown) => {
        if (isActive) {
          setError(new Error("The court view could not be created.", { cause }));
          onUnavailable();
        }
      },
    );
    return () => {
      isActive = false;
      created?.destroy();
    };
  }, [onUnavailable]);

  useEffect(() => {
    if (view === null) {
      return undefined;
    }
    let lastFrame: number | null = null;
    let lastShown: MatchPlayback | null = null;
    let request = 0;
    const showFrame = (now: number): void => {
      const passed = lastFrame === null ? 0 : (now - lastFrame) / MILLISECONDS_PER_SECOND;
      lastFrame = now;
      store.actions.advance(Math.min(passed, MAX_FRAME_TIME));
      const current = store.getState();
      if (current !== lastShown) {
        lastShown = current;
        showPlayback(view, current);
      }
      request = requestAnimationFrame(showFrame);
    };
    request = requestAnimationFrame(showFrame);
    return () => {
      cancelAnimationFrame(request);
    };
  }, [view, store]);

  if (error !== null) {
    return (
      <p role="alert">
        Der Platz kann nicht angezeigt werden. Bitte prüfe, ob im Browser WebGL eingeschaltet ist.
      </p>
    );
  }
  return <div className="match-canvas" ref={host} />;
}
