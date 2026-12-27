import { useEffect, useRef, useState } from "react";
import { createCourtView, type CourtView } from "./court-view";
import { sceneAt, type PointTimeline } from "./point-timeline";

const MILLISECONDS_PER_SECOND = 1000;
/** After a longer gap, e.g. in a hidden tab, the picture goes on instead of jumping ahead. */
const MAX_FRAME_TIME = 0.1;

type MatchCanvasProps = {
  readonly timeline: PointTimeline;
  /** `false` shows the first picture of the timeline and waits. */
  readonly isPlaying: boolean;
  /** Called once when the final picture is reached. */
  readonly onFinished: () => void;
  /** Called once if the browser cannot draw the court; the message is shown here. */
  readonly onUnavailable: () => void;
};

/** Plays the timeline of a point in real time. */
export function MatchCanvas({ timeline, isPlaying, onFinished, onUnavailable }: MatchCanvasProps) {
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
    view.show(sceneAt(timeline, 0));
    if (!isPlaying) {
      return undefined;
    }
    let time = 0;
    let lastFrame: number | null = null;
    let request = 0;
    const showFrame = (now: number): void => {
      const passed = lastFrame === null ? 0 : (now - lastFrame) / MILLISECONDS_PER_SECOND;
      lastFrame = now;
      time += Math.min(passed, MAX_FRAME_TIME);
      view.show(sceneAt(timeline, time));
      if (time >= timeline.duration) {
        onFinished();
        return;
      }
      request = requestAnimationFrame(showFrame);
    };
    request = requestAnimationFrame(showFrame);
    return () => {
      cancelAnimationFrame(request);
    };
  }, [view, timeline, isPlaying, onFinished]);

  if (error !== null) {
    return (
      <p role="alert">
        Der Platz kann nicht angezeigt werden. Bitte prüfe, ob im Browser WebGL eingeschaltet ist.
      </p>
    );
  }
  return <div className="match-canvas" ref={host} />;
}
