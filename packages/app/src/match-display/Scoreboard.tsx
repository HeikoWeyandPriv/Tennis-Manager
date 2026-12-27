import { PLAYER_LABEL, playerPointsText, playerSetGamesText } from "@tennis-manager/match-text";
import type { PlayerId } from "@tennis-manager/engine";
import { useStore } from "zustand";
import { PLAYER_COLORS } from "./colors";
import { shownScore } from "./match-playback";
import type { MatchStore } from "./match-store";

const PLAYERS: readonly PlayerId[] = ["playerA", "playerB"];

/** The current score; a point counts only when it is over on the court. */
export function Scoreboard({ store }: { readonly store: MatchStore }) {
  const shown = useStore(store, shownScore);
  const isOver = useStore(store, ({ stage }) => stage.kind === "matchEnd");
  if (shown === null) {
    return null;
  }
  const { score, server } = shown;
  return (
    <table className="scoreboard">
      <caption>Spielstand</caption>
      <thead>
        <tr>
          <th scope="col">Spieler</th>
          {score.setResults.map((_, index) => (
            <th key={index} scope="col">{`Satz ${String(index + 1)}`}</th>
          ))}
          <th scope="col">Sätze</th>
          {!isOver && <th scope="col">Games</th>}
          {!isOver && <th scope="col">Punkte</th>}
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
            {score.setResults.map((result, index) => (
              <td key={index}>{playerSetGamesText(result, player)}</td>
            ))}
            <td>{score.sets[player]}</td>
            {!isOver && <td>{score.games[player]}</td>}
            {!isOver && <td className="points">{playerPointsText(score, player)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
