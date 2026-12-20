import { STANDARD_SCORING_FORMAT } from "@tennis-manager/engine";

/** Placeholder page until the first real UI exists (M5); shows a real engine value. */
export function App() {
  const { setsToWin, gamesPerSet, tiebreakPoints } = STANDARD_SCORING_FORMAT;
  return (
    <main>
      <h1>Tennis Manager</h1>
      <p>
        Zählformat Standard: {setsToWin} Gewinnsätze, {gamesPerSet} Games pro Satz, Tiebreak bis{" "}
        {tiebreakPoints} Punkte
      </p>
    </main>
  );
}
