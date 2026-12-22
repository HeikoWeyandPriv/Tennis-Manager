// Score log script (Spielstandverlauf): prints a match as readable German text for the
// project owner, who accepts M1 without reading code (docs/design/README.md, Issue #94).
//   pnpm tool score-log [--match-seed N] [--punktquelle-seed N] [--aufschlaeger-quote P]
//   pnpm tool score-log --drehbuch <name>   |   pnpm tool score-log --liste
import type {
  Importance,
  MatchEvent,
  MatchScore,
  PerPlayer,
  PlayerId,
  SetResult,
} from "@tennis-manager/engine";
import { STANDARD_SCORING_FORMAT } from "@tennis-manager/engine";
import { inputAfterMatchEnd, playMatch, playPoints } from "./match-play.ts";
import type { PlayedMatch, PlayedPoint } from "./match-play.ts";
import { createPointSource, DEFAULT_SERVER_WIN_PROBABILITY } from "./point-source.ts";
import { SCENARIOS } from "./scenarios.ts";
import type { Scenario } from "./scenarios.ts";

/** Short names of the players in all logs. */
export const PLAYER_LABEL: { readonly [P in PlayerId]: string } = { playerA: "A", playerB: "B" };

/**
 * Names of the importance stages in a normal game, as in the table of
 * docs/design/01-match-loop.md ("Wichtigkeit"); stages 2 to 5 are glossary terms.
 */
const IMPORTANCE_LABEL: { readonly [I in Importance]: string } = {
  0: "normaler Punkt",
  1: "Einstand oder 30:30",
  2: "Spielball",
  3: "Breakball",
  4: "Satzball",
  5: "Matchball",
};

// A tiebreak is one game, so it has no game point and no break point; stages 2 and 3
// apply directly (docs/design/01-match-loop.md, "Wichtigkeit"). Stages 0 and 1 do not occur.
const TIEBREAK_IMPORTANCE_LABEL: { readonly [I in Importance]: string } = {
  ...IMPORTANCE_LABEL,
  2: "Tiebreak-Punkt",
  3: "Tiebreak-Gleichstand",
};

// Game points 0 to 3 are shown as 0, 15, 30, 40; advantage and deuce are special (ADR 0015).
const GAME_POINT_LABEL = ["0", "15", "30", "40"];
// Fixed tennis rule, not a balancing value (code-conventions.md, §4): 3 points (40) each
// is deuce, see docs/design/01-match-loop.md ("Zählung"). The engine keeps its own copy
// internal, so the display needs this one.
const DEUCE_POINTS = 3;

function pair(counts: PerPlayer): string {
  return `${String(counts.playerA)}:${String(counts.playerB)}`;
}

/** Shows the points of a game: 15:30, Einstand, Vorteil A. */
function gamePointsText(points: PerPlayer): string {
  const { playerA, playerB } = points;
  if (playerA >= DEUCE_POINTS && playerB >= DEUCE_POINTS) {
    if (playerA === playerB) {
      return "Einstand";
    }
    return `Vorteil ${playerA > playerB ? "A" : "B"}`;
  }
  const label = (count: number): string => GAME_POINT_LABEL[count] ?? String(count);
  return `${label(playerA)}:${label(playerB)}`;
}

function pointsText(score: MatchScore): string {
  return score.tiebreak === null
    ? gamePointsText(score.points)
    : `Tiebreak ${pair(score.tiebreak.points)}`;
}

/**
 * Shows a set result the usual tennis way, always from the view A:B: 6:4, or 7:6 (5) after
 * a tiebreak, where the number in brackets is the tiebreak points of the set's loser
 * (Issue #100; "Satzergebnis" in docs/design/glossar.md).
 */
function setResultText(setResult: SetResult): string {
  if (setResult.tiebreak === null) {
    return pair(setResult.games);
  }
  const loser: PlayerId = setResult.winningPlayer === "playerA" ? "playerB" : "playerA";
  return `${pair(setResult.games)} (${String(setResult.tiebreak[loser])})`;
}

function setResultsText(setResults: readonly SetResult[]): string {
  return setResults.map(setResultText).join(", ");
}

/** The marker line of an event, or `null` for the point event (it has its own line). */
function markerText(event: MatchEvent, endsSet: boolean): string | null {
  switch (event.kind) {
    case "point":
      return null;
    case "game": {
      const winner = PLAYER_LABEL[event.winningPlayer];
      // After a set-winning game the score already shows the new set at 0:0.
      if (endsSet) {
        return `>>> GAME für ${winner} – der Satz ist entschieden`;
      }
      const base = `>>> GAME für ${winner}: Games ${pair(event.score.games)}`;
      return event.score.tiebreak === null ? base : `${base} – ein Tiebreak beginnt`;
    }
    case "set":
      return (
        `=== SATZ für ${PLAYER_LABEL[event.winningPlayer]}: ${setResultText(event.setResult)}, ` +
        `Sätze ${pair(event.score.sets)} ===`
      );
    case "changeover":
      return "--- CHANGEOVER: Seitenwechsel ---";
    case "setBreak":
      return "--- SATZPAUSE ---";
    case "match": {
      return (
        `*** MATCHENDE: ${PLAYER_LABEL[event.winningPlayer]} gewinnt ` +
        `${pair(event.score.sets)} (${setResultsText(event.score.setResults)}) ***`
      );
    }
  }
}

/**
 * The score within the game or tiebreak after the point. The events show the score after
 * the whole step (ADR 0015), so after a game-ending point it already shows the next game;
 * the line says "Game" instead and the end of a tiebreak shows its final points.
 */
function pointScoreText(played: PlayedPoint, score: MatchScore): string {
  const events = played.result.events;
  if (!events.some((event) => event.kind === "game")) {
    return pointsText(score);
  }
  if (played.inTiebreak) {
    const setEvent = events.find((event) => event.kind === "set");
    if (setEvent?.kind === "set" && setEvent.setResult.tiebreak !== null) {
      return `Tiebreak ${pair(setEvent.setResult.tiebreak)}`;
    }
  }
  return "Game";
}

/**
 * One line per point: point, server, importance, winner and the score within the game or
 * tiebreak. Games and sets only appear in the marker lines when they change (Issue #100).
 */
function pointLine(played: PlayedPoint): string | null {
  const pointEvent = played.result.events.find((event) => event.kind === "point");
  if (pointEvent?.kind !== "point") {
    return null;
  }
  const { score, importance } = pointEvent;
  const importanceLabel = (played.inTiebreak ? TIEBREAK_IMPORTANCE_LABEL : IMPORTANCE_LABEL)[
    importance
  ];
  return [
    `Punkt ${String(played.number).padStart(3)}`,
    `Aufschläger ${PLAYER_LABEL[played.server]}`,
    `Wichtigkeit ${String(importance)} (${importanceLabel})`,
    `Punkt für ${PLAYER_LABEL[pointEvent.winningPlayer]}`,
    pointScoreText(played, score),
  ].join(" | ");
}

/**
 * Formats a played match as German text: a header, one line per point and a marker line
 * for every game, set, changeover, set break and the match end. `headerLines` describe
 * where the points come from (seeds, rate or scenario).
 */
export function formatMatch(
  played: PlayedMatch,
  headerLines: readonly string[],
  rejection?: string | null,
): string {
  const { setsToWin, gamesPerSet, tiebreakPoints } = played.config.scoringFormat;
  const lines: string[] = [
    ...headerLines,
    `Zählformat: ${String(setsToWin)} Gewinnsätze, ${String(gamesPerSet)} Games pro Satz, ` +
      `Tiebreak bis ${String(tiebreakPoints)}`,
    `Erster Aufschläger: ${PLAYER_LABEL[played.initialState.server]}`,
    "",
  ];
  for (const point of played.points) {
    const line = pointLine(point);
    if (line !== null) {
      lines.push(line);
    }
    const endsSet = point.result.events.some((event) => event.kind === "set");
    for (const event of point.result.events) {
      const marker = markerText(event, endsSet);
      if (marker !== null) {
        lines.push(`    ${marker}`);
      }
    }
  }
  lines.push("");
  const { score } = played.finalState;
  const ended = played.points.some((point) =>
    point.result.events.some((event) => event.kind === "match"),
  );
  const setResults =
    score.setResults.length === 0 ? "noch kein Satz beendet" : setResultsText(score.setResults);
  lines.push(
    `Endstand nach ${String(played.points.length)} Punkten: ${setResults}` +
      (ended
        ? ""
        : ` – Match läuft noch, nächster Aufschläger ${PLAYER_LABEL[played.finalState.server]}`),
  );
  if (rejection !== undefined) {
    lines.push(
      rejection === null
        ? "FEHLER: Die Eingabe nach dem Matchende wurde nicht abgelehnt."
        : `Eingabe nach dem Matchende abgelehnt (Fehler der Engine): ${rejection}`,
    );
  }
  return lines.join("\n");
}

/** Plays a scenario and formats it. */
export function formatScenario(scenario: Scenario): string {
  const played = playPoints(
    { scoringFormat: scenario.scoringFormat, seed: 1, firstServer: scenario.firstServer },
    scenario.winners,
  );
  const rejection = scenario.rejectsInputAfterMatchEnd
    ? inputAfterMatchEnd(played.finalState)
    : undefined;
  return formatMatch(
    played,
    [
      `Drehbuch „${scenario.title}“ (${scenario.name})`,
      scenario.description,
      `Feste Punktfolge mit ${String(scenario.winners.length)} Punkten`,
    ],
    rejection,
  );
}

/** Plays a full standard match with the random test point source and formats it. */
export function formatRandomMatch(
  matchSeed: number,
  pointSourceSeed: number,
  serverWinProbability: number,
): string {
  const source = createPointSource(pointSourceSeed, serverWinProbability);
  const played = playMatch({ scoringFormat: STANDARD_SCORING_FORMAT, seed: matchSeed }, (state) =>
    source.next(state.server),
  );
  return formatMatch(played, [
    "Zufälliges Beispielmatch mit der Test-Punktquelle",
    `Match-Seed ${String(matchSeed)}, Seed der Punktquelle ${String(pointSourceSeed)}, ` +
      `Aufschlägerquote ${String(Math.round(serverWinProbability * 1000) / 10)} %`,
  ]);
}

const USAGE = [
  "Aufruf: pnpm tool score-log [Optionen]",
  "  --match-seed <Zahl>          Seed des Matches (Standard 1)",
  "  --punktquelle-seed <Zahl>    Seed der Test-Punktquelle (Standard 1)",
  `  --aufschlaeger-quote <Zahl>  Aufschlägerquote in Prozent (Standard ${String(DEFAULT_SERVER_WIN_PROBABILITY * 100)})`,
  "  --drehbuch <Name>            ein Drehbuch statt eines Zufallsmatches ausgeben",
  "  --liste                      die Drehbücher auflisten",
].join("\n");

type Options = {
  readonly matchSeed: number;
  readonly pointSourceSeed: number;
  readonly serverWinPercent: number;
  readonly scenario: string | null;
  readonly list: boolean;
};

export const INVALID_SEED = "Ein Seed muss eine ganze Zahl von 0 bis 4294967295 sein.";

/** Whether a number is a 32-bit seed (ADR 0016). */
export function isValidSeed(seed: number): boolean {
  return Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff;
}

/** Reads the arguments; returns an error text in German if they are invalid. */
function parseArgs(args: readonly string[]): Options | string {
  const values = new Map<string, string>();
  let list = false;
  for (let index = 0; index < args.length; index += 1) {
    const name = args[index] ?? "";
    if (name === "--liste") {
      list = true;
      continue;
    }
    const value = args[index + 1];
    if (!name.startsWith("--") || value === undefined) {
      return `Ungültiges Argument „${name}“.`;
    }
    values.set(name, value);
    index += 1;
  }
  const number = (name: string, fallback: number): number =>
    values.has(name) ? Number(values.get(name)) : fallback;
  const known = ["--match-seed", "--punktquelle-seed", "--aufschlaeger-quote", "--drehbuch"];
  const unknown = [...values.keys()].find((name) => !known.includes(name));
  if (unknown !== undefined) {
    return `Unbekannte Option „${unknown}“.`;
  }
  const matchSeed = number("--match-seed", 1);
  const pointSourceSeed = number("--punktquelle-seed", 1);
  const serverWinPercent = number("--aufschlaeger-quote", DEFAULT_SERVER_WIN_PROBABILITY * 100);
  if (!isValidSeed(matchSeed) || !isValidSeed(pointSourceSeed)) {
    return INVALID_SEED;
  }
  if (!(serverWinPercent > 0 && serverWinPercent < 100)) {
    return "Die Aufschlägerquote muss größer als 0 und kleiner als 100 (Prozent) sein.";
  }
  return {
    matchSeed,
    pointSourceSeed,
    serverWinPercent,
    scenario: values.get("--drehbuch") ?? null,
    list,
  };
}

export function main(args: string[]): void {
  const options = parseArgs(args);
  if (typeof options === "string") {
    console.error(`${options}\n${USAGE}`);
    process.exitCode = 1;
    return;
  }
  if (options.list) {
    for (const scenario of SCENARIOS) {
      console.log(`${scenario.name}: ${scenario.title}`);
    }
    return;
  }
  if (options.scenario !== null) {
    const scenario = SCENARIOS.find((candidate) => candidate.name === options.scenario);
    if (scenario === undefined) {
      console.error(`Unbekanntes Drehbuch „${options.scenario}“. Mit --liste anzeigen.`);
      process.exitCode = 1;
      return;
    }
    console.log(formatScenario(scenario));
    return;
  }
  console.log(
    formatRandomMatch(options.matchSeed, options.pointSourceSeed, options.serverWinPercent / 100),
  );
}
