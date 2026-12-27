import { useCallback, useState } from "react";
import { COLORS } from "./colors";
import { MatchCanvas } from "./MatchCanvas";
import "./match-display.css";
import { playNextPoint, startNeutralMatch, type PlayedPoint } from "./played-point";
import { TrailLegend } from "./TrailLegend";

/**
 * Fixed until matches can be started (issue #190): the first five points of this match show
 * a fault, a double fault, a net ball, an out ball, a winner and an ace.
 */
const SEED = 279;

/** Hands the central colors to the style sheet. */
const PAGE_STYLE = {
  color: COLORS.outline,
  backgroundColor: COLORS.page,
  "--button-color": COLORS.button,
} as const;

type PointResult = { readonly point: PlayedPoint | null; readonly error: Error | null };

/** Errors of the engine end here and become a message (code-conventions.md, §3). */
function tryToPlay(play: () => PlayedPoint): PointResult {
  try {
    return { point: play(), error: null };
  } catch (cause) {
    return { point: null, error: new Error("The next point could not be played.", { cause }) };
  }
}

/** Waiting for the start, playing a point, or showing its final picture. */
type Phase = "ready" | "playing" | "finished";

/** Shows a match from above, one point per click. */
export function MatchDisplay() {
  const [{ point, error }, setResult] = useState(() =>
    tryToPlay(() => playNextPoint(startNeutralMatch(SEED))),
  );
  const [phase, setPhase] = useState<Phase>("ready");
  const [canDraw, setCanDraw] = useState(true);
  const finishPoint = useCallback(() => {
    setPhase("finished");
  }, []);
  const stopWithoutPicture = useCallback(() => {
    setCanDraw(false);
  }, []);

  const showNextPoint = (): void => {
    if (point === null) {
      return;
    }
    if (phase === "finished") {
      const next = tryToPlay(() => playNextPoint(point.state));
      if (next.error !== null) {
        // The last point stays visible next to the message.
        setResult({ point, error: next.error });
        return;
      }
      setResult(next);
    }
    setPhase("playing");
  };
  const isMatchOver = phase === "finished" && point?.isMatchOver === true;

  return (
    <main className="match-display" style={PAGE_STYLE}>
      {point !== null && (
        <MatchCanvas
          timeline={point.timeline}
          isPlaying={phase !== "ready"}
          onFinished={finishPoint}
          onUnavailable={stopWithoutPicture}
        />
      )}
      <aside>
        <h1>Tennis Manager</h1>
        <button
          type="button"
          onClick={showNextPoint}
          disabled={phase === "playing" || isMatchOver || error !== null || !canDraw}
        >
          Nächster Punkt
        </button>
        {isMatchOver && <p>Das Match ist zu Ende.</p>}
        {error !== null && <p role="alert">Der nächste Punkt konnte nicht berechnet werden.</p>}
        <TrailLegend />
      </aside>
    </main>
  );
}
