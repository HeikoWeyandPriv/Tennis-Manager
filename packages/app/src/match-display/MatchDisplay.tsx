import type { MatchLogDetail } from "@tennis-manager/match-text";
import { useCallback, useState } from "react";
import { COLORS } from "./colors";
import { CourtOverlay } from "./CourtOverlay";
import { MatchCanvas } from "./MatchCanvas";
import { MatchLog } from "./MatchLog";
import "./match-display.css";
import { createMatchStore } from "./match-store";
import { PlaybackControls } from "./PlaybackControls";
import { Scoreboard } from "./Scoreboard";
import { TrailLegend } from "./TrailLegend";

/** Hands the central colors to the style sheet. */
const PAGE_STYLE = {
  color: COLORS.outline,
  backgroundColor: COLORS.page,
  "--button-color": COLORS.button,
  "--pressed-color": COLORS.pressedButton,
} as const;

/** Shows a whole match from above, from its start to the final score. */
export function MatchDisplay() {
  const [store] = useState(() => createMatchStore());
  const [canDraw, setCanDraw] = useState(true);
  // Both belong to the page and not to a match, so they stay for the next one.
  const [isLogShown, setIsLogShown] = useState(false);
  const [logDetail, setLogDetail] = useState<MatchLogDetail>("short");
  const stopWithoutPicture = useCallback(() => {
    setCanDraw(false);
  }, []);

  return (
    <main className="match-display" style={PAGE_STYLE}>
      <div className="court-area">
        <MatchCanvas store={store} onUnavailable={stopWithoutPicture} />
        <CourtOverlay store={store} />
      </div>
      <aside>
        <div>
          {/* The button shares the line with the title, so it needs no height of its own. */}
          <header>
            <h1>Tennis Manager</h1>
            <button
              type="button"
              onClick={() => {
                setIsLogShown(!isLogShown);
              }}
            >
              {isLogShown ? "Textprotokoll ausblenden" : "Textprotokoll einblenden"}
            </button>
          </header>
          <Scoreboard store={store} />
          <PlaybackControls store={store} canStart={canDraw} />
        </div>
        {/* There is not enough height for both on a small screen. */}
        {isLogShown ? (
          <MatchLog store={store} detail={logDetail} onDetailChange={setLogDetail} />
        ) : (
          <TrailLegend />
        )}
      </aside>
    </main>
  );
}
