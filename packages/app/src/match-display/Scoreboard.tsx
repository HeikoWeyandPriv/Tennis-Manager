import { PLAYER_LABEL, playerPointsText, playerSetGamesText } from "@tennis-manager/match-text";
import type { PlayerId } from "@tennis-manager/engine";
import { useStore } from "zustand";
import { PLAYER_COLORS } from "./colors";
import { shownScore } from "./match-playback";
import type { MatchStore } from "./match-store";

const PLAYERS: readonly PlayerId[] = ["playerA", "playerB"];

/** Points first, then the games of every set; a point counts only when it is over on the court. */
export function Scoreboard({ store }: { readonly store: MatchStore }) {
  const shown = useStore(store, shownScore);
  const isOver = useStore(store, ({ stage }) => stage.kind === "matchEnd");
  if (shown === null) {
    return null;
  }
  const { score, server } = shown;
  // The running set gets a column like the finished ones.
  const setCount = score.setResults.length + (isOver ? 0 : 1);
  return (
    <table className="scoreboard">
      <caption>Spielstand</caption>
      <thead>
        <tr>
          <th scope="col">Spieler</th>
          {!isOver && <th scope="col">Punkte</th>}
          {Array.from({ length: setCount }, (_, index) => (
            <th key={index} scope="col">{`Satz ${String(index + 1)}`}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {PLAYERS.map((player) => (
          <tr key={player}>
            <th scope="row">
              <span className="shirt" style={{ backgroundColor: PLAYER_COLORS[player].shirt }} />
              {`Spieler ${PLAYER_LABEL[player]}`}
              {!isOver && player === server && (
                <span className="server" role="img" aria-label="Aufschlag">
                  ●
                </span>
              )}
            </th>
            {!isOver && <td className="points">{playerPointsText(score, player)}</td>}
            {score.setResults.map((result, index) => (
              <td key={index}>{playerSetGamesText(result, player)}</td>
            ))}
            {!isOver && <td>{score.games[player]}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
