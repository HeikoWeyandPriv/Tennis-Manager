// Match log script (Textprotokoll): plays a match with the real point simulation, up to the
// chosen stop, and prints it as readable German text: every point shot by shot (issue #172),
// or in one line per point with `--kurz` (issue #174).
// Like the app it only uses `startMatch` and `step` (ADR 0015).
//   pnpm tool match-log [--seed N] [--bis punkt|game|satz|match] [--spieler-a <Vorlage>] ...
import { BALANCING, createPlayer, PLAYER_TEMPLATES } from "@tennis-manager/config";
import type { PlayerTemplate } from "@tennis-manager/config";
import { STANDARD_SCORING_FORMAT, startMatch, step } from "@tennis-manager/engine";
import type {
  ArrivalBand,
  Coordinate,
  CourtHalf,
  Handedness,
  Importance,
  MatchEvent,
  MatchScore,
  MatchState,
  NamedArea,
  PerPlayer,
  Player,
  PlayerId,
  PointEnding,
  ServeType,
  ServiceSide,
  SetResult,
  ShotEvent,
  ShotIntermediateValues,
  ShotSide,
  ShotType,
  StepResult,
} from "@tennis-manager/engine";

/** The engine knows no names (ADR 0015); the log calls the players A and B. */
const PLAYER_LABEL: { readonly [P in PlayerId]: string } = { playerA: "A", playerB: "B" };

const SHOT_TYPE_LABEL: { readonly [T in ShotType]: string } = {
  power: "Power",
  topspin: "Topspin",
  slice: "Slice",
  dropShot: "Stop",
  lob: "Lob",
};
const SERVE_TYPE_LABEL: { readonly [T in ServeType]: string } = {
  power: "Power",
  kick: "Kick",
  slice: "Slice",
};
const SHOT_SIDE_LABEL: { readonly [S in ShotSide]: string } = {
  forehand: "Vorhand",
  backhand: "Rückhand",
};
const SERVICE_SIDE_LABEL: { readonly [S in ServiceSide]: string } = {
  deuce: "Einstandseite",
  advantage: "Vorteilseite",
};
/** As seen by the player who hit the ball (docs/design/02-punktsimulation.md). */
const AREA_LABEL: { readonly [A in NamedArea]: string } = {
  shortLeft: "kurz links",
  shortCenter: "kurz Mitte",
  shortRight: "kurz rechts",
  middleLeft: "mittel links",
  middleCenter: "mittel Mitte",
  middleRight: "mittel rechts",
  deepLeft: "tief links",
  deepCenter: "tief Mitte",
  deepRight: "tief rechts",
  outClose: "Aus knapp",
  outFar: "Aus weit",
  net: "Netz",
};
const COURT_HALF_LABEL: { readonly [H in CourtHalf]: string } = { lower: "unten", upper: "oben" };
const ARRIVAL_LABEL: { readonly [B in ArrivalBand]: string } = {
  comfortable: "erreicht ihn bequem",
  underPressure: "erreicht ihn unter Druck",
  barely: "erreicht ihn knapp",
  missed: "erreicht ihn nicht",
};
const ENDING_LABEL: { readonly [E in PointEnding]: string } = {
  ace: "Ass",
  doubleFault: "Doppelfehler",
  winner: "Winner",
  forcedError: "Erzwungener Fehler",
  unforcedError: "Unerzwungener Fehler",
};

const KMH_PER_METER_PER_SECOND = 3.6;
/** Aligns the details below the text of their shot. */
const DETAIL_INDENT = " ".repeat(6);
/** One line per point needs no blank lines in between; the indent sets the markers apart. */
const LONG_LAYOUT = { separator: "\n\n", markerIndent: "" };
const SHORT_LAYOUT = { separator: "\n", markerIndent: " ".repeat(4) };

function otherLabel(player: PlayerId): string {
  return PLAYER_LABEL[player === "playerA" ? "playerB" : "playerA"];
}

function decimal(value: number, digits = 1): string {
  return value.toFixed(digits).replace(".", ",");
}

function percent(probability: number): string {
  return `${decimal(probability * 100)} %`;
}

function kmh(metersPerSecond: number): string {
  return `${String(Math.round(metersPerSecond * KMH_PER_METER_PER_SECOND))} km/h`;
}

function coordinateText({ x, y }: Coordinate): string {
  return `(${String(x)}, ${String(y)})`;
}

/** A shot without its number and without what the opponent does. */
function shotText({ hittingPlayer, shot, ballSpeed, namedArea, result }: ShotEvent): string {
  const player = PLAYER_LABEL[hittingPlayer];
  const shotName =
    shot.kind === "serve"
      ? `${String(shot.serveNumber)}. Aufschlag ${player}: ${SERVE_TYPE_LABEL[shot.serveType]}`
      : `${player}: ${SHOT_SIDE_LABEL[shot.shotSide]} ${SHOT_TYPE_LABEL[shot.shotType]}`;
  const lineBall = result === "lineBall" ? " (Linienball)" : "";
  return `${shotName}, ${kmh(ballSpeed)}, ${AREA_LABEL[namedArea]}${lineBall}`;
}

/** The points of the event; coordinates in decimeters, absolute to the court. */
function coordinatesLine(event: ShotEvent): string {
  const parts = [`Kontaktpunkt ${coordinateText(event.contactPoint)}`];
  if (event.netSpot !== null) {
    parts.push(`Netzstelle ${coordinateText(event.netSpot)}`);
  }
  if (event.bouncePoint !== null) {
    parts.push(`Aufsetzpunkt ${coordinateText(event.bouncePoint)}`);
  }
  if (event.opponentArrival !== null) {
    parts.push(`optimaler Schlagort ${coordinateText(event.opponentArrival.optimalHitPoint)}`);
  }
  parts.push(
    `Endposition ${otherLabel(event.hittingPlayer)} ${coordinateText(event.opponentEndPosition)}`,
  );
  return parts.join(", ");
}

const SHOT_TYPES: readonly ShotType[] = ["power", "topspin", "slice", "dropShot", "lob"];

/** All values of docs/design/02-punktsimulation.md ("Zwischenwerte"), in order of calculation. */
function intermediateValueLines(event: ShotEvent, values: ShotIntermediateValues): string[] {
  const { shotChoice, targetChoice, execution, opponentArrival } = values;
  const lines: string[] = [];
  if (shotChoice !== null) {
    for (const shotType of SHOT_TYPES) {
      const typeValues = shotChoice[shotType];
      lines.push(
        `Schlagwahl ${SHOT_TYPE_LABEL[shotType]}: Schlagmix ${String(typeValues.shotMixPercentage)} %, ` +
          `persönlicher Anspruch ${decimal(typeValues.personalShotDemand)}, ` +
          `Machbarkeit ${percent(typeValues.feasibility)}, ` +
          `Eignung ${decimal(typeValues.suitability, 2)}, Anteil ${percent(typeValues.probability)}`,
      );
    }
  }
  const { targetSideProbabilities: sides } = targetChoice;
  lines.push(
    `Zielwahl: Vorhandseite ${percent(sides.forehand)}, Rückhandseite ${percent(sides.backhand)}, ` +
      `gewählt ${SHOT_SIDE_LABEL[targetChoice.targetSide]}seite, ` +
      `Linienabstand ${decimal(targetChoice.lineMargin)} dm, ` +
      `Zielpunkt ${coordinateText(targetChoice.targetPoint)}`,
  );
  const { net, scatter, ballSpeed } = execution;
  lines.push(
    `Ausführung Netz: Fähigkeit ${decimal(net.contributions.skill)} + ` +
      `Sicherheit ${decimal(net.contributions.safety)} = ${decimal(net.weightedSum)}, ` +
      `Zuschlag +${percent(net.surcharge)}, Ergebnis ${percent(net.result)}`,
    `Ausführung Streuung: Ankunftsqualität ${decimal(scatter.contributions.arrivalQuality)} + ` +
      `Fähigkeit ${decimal(scatter.contributions.skill)} = ${decimal(scatter.weightedSum)}, ` +
      `Zuschlag ×${decimal(scatter.surcharge, 2)}, Ergebnis ${decimal(scatter.result)} dm`,
    `Ausführung Geschwindigkeit: Risiko ${decimal(ballSpeed.contributions.risk)} + ` +
      `Fähigkeit ${decimal(ballSpeed.contributions.skill)} = ${decimal(ballSpeed.weightedSum)}, ` +
      `Ergebnis ${decimal(ballSpeed.result)} m/s, Flugzeit ${decimal(event.flightTime, 2)} s`,
  );
  if (opponentArrival !== null) {
    lines.push(
      `Ankunft ${otherLabel(event.hittingPlayer)}: ${SHOT_SIDE_LABEL[opponentArrival.shotSide]}, ` +
        `Reaktionszeit ${decimal(opponentArrival.reactionTime, 2)} s, ` +
        `Laufgeschwindigkeit ${decimal(opponentArrival.runningSpeed)} m/s, ` +
        `gelaufene Strecke ${decimal(opponentArrival.distanceCovered)} dm, ` +
        `optimale Entfernung ${decimal(opponentArrival.optimalDistance)} dm, ` +
        `Zeitreserve ${decimal(opponentArrival.timeReserve, 2)} s, ` +
        `verbleibende Abweichung ${decimal(opponentArrival.remainingDeviation)} dm, ` +
        `Ankunftsqualität ${decimal(opponentArrival.arrivalQuality)}`,
    );
  }
  return lines;
}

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

/** Two counts in the order A:B, or with the given player first. */
function pair(counts: PerPlayer, firstPlayer: PlayerId = "playerA"): string {
  const secondPlayer: PlayerId = firstPlayer === "playerA" ? "playerB" : "playerA";
  return `${String(counts[firstPlayer])}:${String(counts[secondPlayer])}`;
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
 * Shows a set result the usual tennis way, in the order A:B or with the given player first:
 * 6:4, or 7:6 (5) after a tiebreak, where the number in brackets is the tiebreak points of the set's loser
 * (Issue #100; "Satzergebnis" in docs/design/glossar.md).
 */
function setResultText(setResult: SetResult, firstPlayer: PlayerId = "playerA"): string {
  if (setResult.tiebreak === null) {
    return pair(setResult.games, firstPlayer);
  }
  const loser: PlayerId = setResult.winningPlayer === "playerA" ? "playerB" : "playerA";
  return `${pair(setResult.games, firstPlayer)} (${String(setResult.tiebreak[loser])})`;
}

/**
 * Side of the next serve: deuce side at an even sum of points in the game or tiebreak
 * (docs/design/01-match-loop.md, "Aufschlag"). The engine derives it the same way.
 */
function serviceSideText(score: MatchScore): string {
  const { playerA, playerB } = (score.tiebreak ?? score).points;
  return SERVICE_SIDE_LABEL[(playerA + playerB) % 2 === 0 ? "deuce" : "advantage"];
}

/** Whether the players switch court halves and where A stands then, as the engine says. */
function courtHalfText(before: MatchState, after: MatchState): string {
  const half = after.courtHalves.playerA;
  return half === before.courtHalves.playerA
    ? "kein Seitenwechsel"
    : `Seitenwechsel, A jetzt ${COURT_HALF_LABEL[half]}`;
}

/** The marker line of an event, or `null` for a shot and for the point (they have their own lines). */
function markerText(event: MatchEvent, point: LoggedPoint): string | null {
  switch (event.kind) {
    case "shot":
    case "point":
      return null;
    case "game": {
      const winner = PLAYER_LABEL[event.winningPlayer];
      // After a set-winning game the score already shows the new set at 0:0.
      if (point.result.events.some(({ kind }) => kind === "set")) {
        return `>>> GAME für ${winner} – der Satz ist entschieden`;
      }
      const { games, sets, setResults, tiebreak } = event.score;
      // From the 2nd set on the games alone do not tell how the match stands.
      const setsText = setResults.length === 0 ? "" : `, Sätze ${pair(sets)}`;
      const tiebreakText = tiebreak === null ? "" : " – ein Tiebreak beginnt";
      return `>>> GAME für ${winner}: Games ${pair(games)}${setsText}${tiebreakText}`;
    }
    case "set":
      return (
        `=== SATZ für ${PLAYER_LABEL[event.winningPlayer]}: ${setResultText(event.setResult)}, ` +
        `Sätze ${pair(event.score.sets)} ===`
      );
    case "changeover":
      return `--- CHANGEOVER: ${courtHalfText(point.before, point.result.state)} ---`;
    case "setBreak":
      return `--- SATZPAUSE: ${courtHalfText(point.before, point.result.state)} ---`;
    case "match": {
      // The only line with the winner first instead of A:B (issue #143).
      const { winningPlayer, score } = event;
      const results = score.setResults.map((result) => setResultText(result, winningPlayer));
      return (
        `*** MATCHENDE: ${PLAYER_LABEL[winningPlayer]} gewinnt ` +
        `${pair(score.sets, winningPlayer)} (${results.join(", ")}) ***`
      );
    }
  }
}

/** One played point: its number in the match, the state before it and the step result. */
export type LoggedPoint = {
  readonly number: number;
  readonly before: MatchState;
  readonly result: StepResult;
};

/**
 * The score within the game or tiebreak after the point. The events show the score after
 * the whole step (ADR 0015), so after a game-ending point it already shows the next game;
 * the line says "Game" instead and the end of a tiebreak shows its final points.
 */
function scoreAfterText({ before, result: { state, events } }: LoggedPoint): string {
  if (!events.some((event) => event.kind === "game")) {
    return pointsText(state.score);
  }
  const setEvent = events.find((event) => event.kind === "set");
  return before.score.tiebreak !== null && setEvent && setEvent.setResult.tiebreak !== null
    ? `Tiebreak ${pair(setEvent.setResult.tiebreak)}`
    : "Game";
}

/**
 * Formats a point: a header, one line per shot with optional details, and the ending.
 * Without shots the header and the ending share one line.
 */
export function formatPoint(
  point: LoggedPoint,
  { withShots, withCoordinates }: Pick<MatchLogOptions, "withShots" | "withCoordinates">,
): string {
  const { number, before, result } = point;
  const shotEvents = result.events.filter((event) => event.kind === "shot");
  const pointEvent = result.events.find((event) => event.kind === "point");
  if (pointEvent === undefined) {
    throw new Error("Invalid step result: expected a point event.");
  }
  const { importance, winningPlayer, pointEnding, shotCount } = pointEvent;

  // The engine counts the shots; faulty serves come first and get no number.
  const faults = shotEvents.length - shotCount;
  const shots = shotEvents.map((event, index) => {
    const shotNumber = index < faults ? "" : String(index - faults + 1);
    return { event, text: `${shotNumber.padStart(2)} ${shotText(event)}` };
  });
  // Only lines with an arrival have a second column.
  const width = Math.max(
    0,
    ...shots.filter(({ event }) => event.opponentArrival !== null).map(({ text }) => text.length),
  );

  const importanceLabel =
    before.score.tiebreak === null ? IMPORTANCE_LABEL : TIEBREAK_IMPORTANCE_LABEL;
  const header = [
    `Punkt ${String(number)}`,
    pointsText(before.score),
    `Aufschlag ${PLAYER_LABEL[before.server]}, ${serviceSideText(before.score)}`,
    `Wichtigkeit ${String(importance)} (${importanceLabel[importance]})`,
  ].join(" | ");
  const ending = `Punkt für ${PLAYER_LABEL[winningPlayer]}: ${ENDING_LABEL[pointEnding]}`;
  const endingWithCount =
    // A double fault has no rally to count.
    pointEnding === "doubleFault"
      ? ending
      : `${ending} nach ${String(shotCount)} ${shotCount === 1 ? "Schlag" : "Schlägen"}`;
  const lastLine = `${endingWithCount} | ${scoreAfterText(point)}`;
  if (!withShots) {
    return `${header} | ${lastLine}`;
  }

  const lines = [header];
  for (const { event, text } of shots) {
    const { opponentArrival, intermediateValues } = event;
    lines.push(
      opponentArrival === null
        ? `${text} – Fehler`
        : `${text.padEnd(width)} | ${otherLabel(event.hittingPlayer)} ` +
            ARRIVAL_LABEL[opponentArrival.arrivalBand],
    );
    const details = [
      ...(withCoordinates ? [coordinatesLine(event)] : []),
      ...(intermediateValues === null ? [] : intermediateValueLines(event, intermediateValues)),
    ];
    lines.push(...details.map((detail) => `${DETAIL_INDENT}${detail}`));
  }
  lines.push(lastLine);
  return lines.join("\n");
}

/** Marker lines for everything that ended with the point (game, set, match) or follows it. */
export function markerLines(point: LoggedPoint, isLastPoint: boolean): string[] {
  return point.result.events.flatMap((event) => {
    // The log stops here, so there is no changeover and no set break to show any more.
    if (isLastPoint && (event.kind === "changeover" || event.kind === "setBreak")) {
      return [];
    }
    const text = markerText(event, point);
    return text === null ? [] : [text];
  });
}

const TEMPLATES = new Map<string, PlayerTemplate>([
  ["neutral", PLAYER_TEMPLATES.neutral],
  ["konterspieler", PLAYER_TEMPLATES.counterpuncher],
  ["aufschlagriese", PLAYER_TEMPLATES.bigServer],
  ["kuenstler", PLAYER_TEMPLATES.artist],
]);
const HANDS = new Map<string, Handedness>([
  ["rechts", "right"],
  ["links", "left"],
]);
const SERVERS = new Map<string, PlayerId>([
  ["A", "playerA"],
  ["B", "playerB"],
]);
/** Where the log stops: after the first event of this kind. */
export type LogStop = "point" | "game" | "set" | "match";
const STOPS = new Map<string, LogStop>([
  ["punkt", "point"],
  ["game", "game"],
  ["satz", "set"],
  ["match", "match"],
]);
const BACKHAND_TYPES = new Map<string, Player["innate"]["backhandType"]>([
  ["einhaendig", "oneHanded"],
  ["beidhaendig", "twoHanded"],
]);

/** Replaces one attribute of a player; the engine checks the range of the value. */
type AttributeSetter = (player: Player, value: number) => Player;
const technical =
  (name: keyof Player["technical"]): AttributeSetter =>
  (player, value) => ({ ...player, technical: { ...player.technical, [name]: value } });
const physical =
  (name: keyof Player["physical"]): AttributeSetter =>
  (player, value) => ({ ...player, physical: { ...player.physical, [name]: value } });
const innate =
  (name: "gameIntelligence" | "height"): AttributeSetter =>
  (player, value) => ({ ...player, innate: { ...player.innate, [name]: value } });
const mental =
  (name: keyof Player["mental"]): AttributeSetter =>
  (player, value) => ({ ...player, mental: { ...player.mental, [name]: value } });

const ATTRIBUTES = new Map<string, AttributeSetter>([
  ["vorhand", technical("forehand")],
  ["rueckhand", technical("backhand")],
  ["power", technical("power")],
  ["topspin", technical("topspin")],
  ["slice", technical("slice")],
  ["stop", technical("dropShot")],
  ["lob", technical("lob")],
  ["netzspiel", technical("netPlay")],
  ["power-aufschlag", technical("powerServe")],
  ["kick-aufschlag", technical("kickServe")],
  ["slice-aufschlag", technical("sliceServe")],
  ["ausdauer", physical("stamina")],
  ["schnelligkeit", physical("quickness")],
  ["regeneration", physical("regeneration")],
  ["koerpergroesse", innate("height")],
  ["spielintelligenz", innate("gameIntelligence")],
  ["mentale-staerke", mental("mentalStrength")],
  ["selbstvertrauen", mental("confidence")],
]);
const BACKHAND_TYPE_ATTRIBUTE = "rueckhandtyp";

const names = (map: ReadonlyMap<string, unknown>): string => [...map.keys()].join(", ");

const USAGE = [
  "Aufruf: pnpm tool match-log [Optionen]",
  "  --seed <Zahl>                     Seed des Matches (Standard 1)",
  "  --bis <Stopp>                     punkt, game, satz oder match: Ende des Protokolls (Standard game)",
  `  --spieler-a, --spieler-b <Name>   Spielervorlage: ${names(TEMPLATES)} (Standard neutral)`,
  `  --hand-a, --hand-b <Hand>         ${names(HANDS)} (Standard rechts)`,
  "  --attribut-a, --attribut-b <Name>=<Wert>",
  "                                    einzelnes Attribut ändern, mehrfach möglich, z. B. slice=80",
  "  --aufschlaeger <Spieler>          A oder B (Standard: Münzwurf)",
  "  --kurz                            je Punkt nur eine Zeile, ohne die Schläge",
  "  --koordinaten                     Koordinaten je Schlag zeigen",
  "  --zwischenwerte                   Zwischenwerte je Schlag zeigen",
  `Attribute: ${names(ATTRIBUTES)}, ${BACKHAND_TYPE_ATTRIBUTE} (${names(BACKHAND_TYPES)})`,
].join("\n");

const INVALID_SEED = "Ein Seed muss eine ganze Zahl von 0 bis 4294967295 sein.";

/** Whether a number is a 32-bit seed (ADR 0016). */
function isValidSeed(seed: number): boolean {
  return Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff;
}

export type MatchLogOptions = {
  readonly seed: number;
  readonly players: { readonly [P in PlayerId]: Player };
  /** `null`: the coin toss of the engine decides. */
  readonly firstServer: PlayerId | null;
  readonly stop: LogStop;
  /** `false`: one line per point. */
  readonly withShots: boolean;
  readonly withCoordinates: boolean;
  readonly withIntermediateValues: boolean;
};

const SHORT_FLAG = "--kurz";
/** They add lines to the shots, so they do not go together with the short form. */
const SHOT_DETAIL_FLAGS = ["--koordinaten", "--zwischenwerte"];
const FLAGS = [SHORT_FLAG, ...SHOT_DETAIL_FLAGS];
const REPEATABLE = ["--attribut-a", "--attribut-b"];
const SINGLE = [
  "--seed",
  "--spieler-a",
  "--spieler-b",
  "--hand-a",
  "--hand-b",
  "--aufschlaeger",
  "--bis",
];

/** Applies `name=value`; returns an error text in German if it is invalid. */
function withAttribute(player: Player, assignment: string): Player | string {
  const [name = "", value = "", ...rest] = assignment.split("=");
  if (value.trim() === "" || rest.length > 0) {
    return `Ungültiges Attribut „${assignment}“, erwartet wird <Name>=<Wert>.`;
  }
  if (name === BACKHAND_TYPE_ATTRIBUTE) {
    const backhandType = BACKHAND_TYPES.get(value);
    return backhandType === undefined
      ? `Ungültiger Rückhandtyp „${value}“. Möglich: ${names(BACKHAND_TYPES)}.`
      : { ...player, innate: { ...player.innate, backhandType } };
  }
  const setAttribute = ATTRIBUTES.get(name);
  if (setAttribute === undefined) {
    return `Unbekanntes Attribut „${name}“.`;
  }
  const number = Number(value);
  return Number.isNaN(number)
    ? `Ungültiger Wert „${value}“ für das Attribut „${name}“.`
    : setAttribute(player, number);
}

/** Reads the arguments; returns an error text in German if they are invalid. */
export function parseArgs(args: readonly string[]): MatchLogOptions | string {
  const flags = new Set<string>();
  const values = new Map<string, string[]>();
  for (let index = 0; index < args.length; index += 1) {
    const name = args[index] ?? "";
    if (FLAGS.includes(name)) {
      flags.add(name);
      continue;
    }
    if (!SINGLE.includes(name) && !REPEATABLE.includes(name)) {
      return `Unbekannte Option „${name}“.`;
    }
    const value = args[index + 1];
    if (value === undefined || value.startsWith("--")) {
      return `Für „${name}“ fehlt der Wert.`;
    }
    const previous = values.get(name) ?? [];
    if (SINGLE.includes(name) && previous.length > 0) {
      return `„${name}“ ist doppelt angegeben.`;
    }
    values.set(name, [...previous, value]);
    index += 1;
  }

  const shotDetailFlag = SHOT_DETAIL_FLAGS.find((flag) => flags.has(flag));
  if (flags.has(SHORT_FLAG) && shotDetailFlag !== undefined) {
    return `„${SHORT_FLAG}“ zeigt keine Schläge und geht nicht zusammen mit „${shotDetailFlag}“.`;
  }

  const invalid = (name: string, map: ReadonlyMap<string, unknown>): string =>
    `Ungültiger Wert „${values.get(name)?.[0] ?? ""}“ für „${name}“. Möglich: ${names(map)}.`;
  const choose = <T>(name: string, map: ReadonlyMap<string, T>, fallback: T): T | undefined => {
    const value = values.get(name)?.[0];
    return value === undefined ? fallback : map.get(value);
  };
  const readPlayer = (suffix: "a" | "b"): Player | string => {
    const template = choose(`--spieler-${suffix}`, TEMPLATES, PLAYER_TEMPLATES.neutral);
    if (template === undefined) {
      return invalid(`--spieler-${suffix}`, TEMPLATES);
    }
    const handedness = choose(`--hand-${suffix}`, HANDS, "right");
    if (handedness === undefined) {
      return invalid(`--hand-${suffix}`, HANDS);
    }
    let player = createPlayer(template, handedness);
    for (const assignment of values.get(`--attribut-${suffix}`) ?? []) {
      const changed = withAttribute(player, assignment);
      if (typeof changed === "string") {
        return changed;
      }
      player = changed;
    }
    return player;
  };

  const seedText = values.get("--seed")?.[0] ?? "1";
  const seed = seedText.trim() === "" ? NaN : Number(seedText);
  if (!isValidSeed(seed)) {
    return INVALID_SEED;
  }
  const playerA = readPlayer("a");
  if (typeof playerA === "string") {
    return playerA;
  }
  const playerB = readPlayer("b");
  if (typeof playerB === "string") {
    return playerB;
  }
  const firstServer = choose<PlayerId | null>("--aufschlaeger", SERVERS, null);
  if (firstServer === undefined) {
    return invalid("--aufschlaeger", SERVERS);
  }
  const stop = choose("--bis", STOPS, "game");
  if (stop === undefined) {
    return invalid("--bis", STOPS);
  }
  return {
    seed,
    players: { playerA, playerB },
    firstServer,
    stop,
    withShots: !flags.has(SHORT_FLAG),
    withCoordinates: flags.has("--koordinaten"),
    withIntermediateValues: flags.has("--zwischenwerte"),
  };
}

/** Plays points until the stop. The caller holds the state, only the engine changes it. */
function playUntil(initialState: MatchState, options: MatchLogOptions): LoggedPoint[] {
  const { stop, withIntermediateValues } = options;
  const points: LoggedPoint[] = [];
  let before = initialState;
  for (;;) {
    const result = step(before, { kind: "playPoint", withIntermediateValues });
    points.push({ number: points.length + 1, before, result });
    if (result.events.some((event) => event.kind === stop)) {
      return points;
    }
    before = result.state;
  }
}

/** Plays the match up to the stop with the real balancing values and formats it. */
export function playAndFormat(options: MatchLogOptions): string {
  const { seed, players, firstServer } = options;
  const initialState = startMatch({
    scoringFormat: STANDARD_SCORING_FORMAT,
    players,
    balancing: BALANCING,
    seed,
    ...(firstServer === null ? {} : { firstServer }),
  });
  const points = playUntil(initialState, options);
  const { separator, markerIndent } = options.withShots ? LONG_LAYOUT : SHORT_LAYOUT;
  const blocks = points.flatMap((point) => {
    const markers = markerLines(point, point === points.at(-1)).map(
      (marker) => `${markerIndent}${marker}`,
    );
    return [formatPoint(point, options), ...(markers.length > 0 ? [markers.join("\n")] : [])];
  });
  const header =
    `Match-Seed ${String(seed)} | ` + `Erster Aufschläger: ${PLAYER_LABEL[initialState.server]}`;
  return `${header}\n\n${blocks.join(separator)}`;
}

export function main(args: string[]): void {
  const options = parseArgs(args);
  if (typeof options === "string") {
    console.error(`${options}\n${USAGE}`);
    process.exitCode = 1;
    return;
  }
  try {
    console.log(playAndFormat(options));
  } catch (error) {
    // The engine checks the player values and the highest number of shots itself.
    console.error(`Fehler der Engine: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
