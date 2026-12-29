/**
 * German text of a played match, point by point (Textprotokoll). The app and the tool
 * `match-log` build it from the same parts; the full detail of the app is the text of the
 * tool without options, the short one exists only in the app (ADR 0020).
 */
import type {
  ArrivalBand,
  Coordinate,
  CourtHalf,
  Importance,
  MatchEvent,
  MatchScore,
  MatchState,
  NamedArea,
  PlayerId,
  PointEnding,
  ServeType,
  ServiceSide,
  ShotEvent,
  ShotIntermediateValues,
  ShotSide,
  ShotMixType,
  ShotType,
} from "@tennis-manager/engine";
import {
  countPairText,
  finalScoreText,
  PLAYER_LABEL,
  pointsText,
  setResultText,
} from "./score-text";

export const SHOT_TYPE_LABEL: { readonly [T in ShotType]: string } = {
  power: "Power",
  topspin: "Topspin",
  slice: "Slice",
  dropShot: "Stop",
  lob: "Lob",
  volley: "Volley",
  smash: "Schmetterball",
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
/** How the opponent reaches the ball ("erreicht ihn ..."). */
const ARRIVAL_LABEL: { readonly [B in ArrivalBand]: string } = {
  comfortable: "bequem",
  underPressure: "unter Druck",
  barely: "knapp",
  missed: "nicht",
};
const ENDING_LABEL: { readonly [E in PointEnding]: string } = {
  ace: "Ass",
  doubleFault: "Doppelfehler",
  winner: "Winner",
  forcedError: "Erzwungener Fehler",
  unforcedError: "Unerzwungener Fehler",
};

const KMH_PER_METER_PER_SECOND = 3.6;
const PERCENT = 100;
/** Digits behind the comma for values that are small, such as seconds and factors. */
const FINE_DIGITS = 2;
/** Width of the shot number at the beginning of a line. */
const SHOT_NUMBER_WIDTH = 2;
const DETAIL_INDENT_WIDTH = 6;
/** The deuce side and the advantage side take turns. */
const SERVICE_SIDES = 2;
/** Aligns the details below the text of their shot. */
const DETAIL_INDENT = " ".repeat(DETAIL_INDENT_WIDTH);

/** A played point as the log needs it: its number in the match, the state around it, the events. */
export type LoggedPoint = {
  readonly number: number;
  readonly before: Pick<MatchState, "score" | "server" | "courtHalves">;
  readonly state: Pick<MatchState, "score" | "courtHalves">;
  readonly events: readonly MatchEvent[];
};

/** Which lines a point gets. */
export type PointLogOptions = {
  /** `false`: one line per point. */
  readonly withShots: boolean;
  readonly withCoordinates: boolean;
};

/** How much the lines of a point tell: only the course, or everything that `match-log` shows. */
export type MatchLogDetail = "short" | "full";

/** How far a point has been shown. */
export type PointProgress = {
  /** Shots whose ball has been hit. */
  readonly hitShots: number;
  /** Shots whose flight is over; only then target and arrival may be told. */
  readonly arrivedShots: number;
};

/** The first line of the log. */
export function matchLogHeader(seed: number, firstServer: PlayerId): string {
  return `Match-Seed ${String(seed)} | Erster Aufschläger: ${PLAYER_LABEL[firstServer]}`;
}

function otherPlayer(player: PlayerId): PlayerId {
  return player === "playerA" ? "playerB" : "playerA";
}

function otherLabel(player: PlayerId): string {
  return PLAYER_LABEL[otherPlayer(player)];
}

function decimal(value: number, digits = 1): string {
  return value.toFixed(digits).replace(".", ",");
}

function percent(probability: number): string {
  return `${decimal(probability * PERCENT)} %`;
}

function kmh(metersPerSecond: number): string {
  return `${String(Math.round(metersPerSecond * KMH_PER_METER_PER_SECOND))} km/h`;
}

function coordinateText({ x, y }: Coordinate): string {
  return `(${String(x)}, ${String(y)})`;
}

/** Who hits the ball, and for a serve which attempt it is. */
function hitterText({ hittingPlayer, shot }: ShotEvent): string {
  const player = PLAYER_LABEL[hittingPlayer];
  return shot.kind === "serve" ? `${String(shot.serveNumber)}. Aufschlag ${player}` : player;
}

function shotTypeText({ shot }: ShotEvent): string {
  return shot.kind === "serve" ? SERVE_TYPE_LABEL[shot.serveType] : SHOT_TYPE_LABEL[shot.shotType];
}

/** The points of the event; coordinates in decimeters, absolute to the court. */
function coordinatesLine(event: ShotEvent): string {
  const parts = [`Kontaktpunkt ${coordinateText(event.contactPoint)}`];
  if (event.netSpot !== null) {
    parts.push(`Netzstelle ${coordinateText(event.netSpot)}`);
  }
  const volleyPoint = event.opponentArrival?.volleyPoint ?? null;
  if (volleyPoint !== null) {
    parts.push(`Volleypunkt ${coordinateText(volleyPoint)}`);
  }
  if (event.bouncePoint !== null) {
    parts.push(`Aufsetzpunkt ${coordinateText(event.bouncePoint)}`);
  }
  if (event.opponentArrival !== null) {
    parts.push(`optimaler Schlagort ${coordinateText(event.opponentArrival.optimalHitPoint)}`);
  }
  parts.push(
    `Endposition ${otherLabel(event.hittingPlayer)} ${coordinateText(event.movements[otherPlayer(event.hittingPlayer)].to)}`,
  );
  return parts.join(", ");
}

const SHOT_MIX_TYPES: readonly ShotMixType[] = ["power", "topspin", "slice", "dropShot", "lob"];

/** All values of docs/design/02-punktsimulation.md ("Zwischenwerte"), in order of calculation. */
function intermediateValueLines(event: ShotEvent, values: ShotIntermediateValues): string[] {
  const { shotChoice, targetChoice, execution, opponentArrival } = values;
  const lines: string[] = [];
  if (shotChoice !== null) {
    for (const shotType of SHOT_MIX_TYPES) {
      const typeValues = shotChoice[shotType];
      lines.push(
        `Schlagwahl ${SHOT_TYPE_LABEL[shotType]}: Schlagmix ${String(typeValues.shotMixPercentage)} %, ` +
          `persönlicher Anspruch ${decimal(typeValues.personalShotDemand)}, ` +
          `Machbarkeit ${percent(typeValues.feasibility)}, ` +
          `Eignung ${decimal(typeValues.suitability, FINE_DIGITS)}, Anteil ${percent(typeValues.probability)}`,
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
      `Zuschlag ×${decimal(scatter.surcharge, FINE_DIGITS)}, Ergebnis ${decimal(scatter.result)} dm`,
    `Ausführung Geschwindigkeit: Risiko ${decimal(ballSpeed.contributions.risk)} + ` +
      `Fähigkeit ${decimal(ballSpeed.contributions.skill)} = ${decimal(ballSpeed.weightedSum)}, ` +
      `Ergebnis ${decimal(ballSpeed.result)} m/s, Flugzeit ${decimal(event.flightTime, FINE_DIGITS)} s`,
  );
  if (opponentArrival !== null) {
    lines.push(
      `Ankunft ${otherLabel(event.hittingPlayer)}: ${SHOT_SIDE_LABEL[opponentArrival.shotSide]}, ` +
        `Reaktionszeit ${decimal(opponentArrival.reactionTime, FINE_DIGITS)} s, ` +
        `Laufgeschwindigkeit ${decimal(opponentArrival.runningSpeed)} m/s, ` +
        `gelaufene Strecke ${decimal(opponentArrival.distanceCovered)} dm, ` +
        `optimale Entfernung ${decimal(opponentArrival.optimalDistance)} dm, ` +
        `Zeitreserve ${decimal(opponentArrival.timeReserve, FINE_DIGITS)} s, ` +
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

/**
 * Side of the next serve: deuce side at an even sum of points in the game or tiebreak
 * (docs/design/01-match-loop.md, "Aufschlag"). The engine derives it the same way.
 */
function serviceSideText(score: MatchScore): string {
  const { playerA, playerB } = (score.tiebreak ?? score).points;
  return SERVICE_SIDE_LABEL[(playerA + playerB) % SERVICE_SIDES === 0 ? "deuce" : "advantage"];
}

/** Whether the players switch court halves and where A stands then, as the engine says. */
function courtHalfText({ before, state }: LoggedPoint): string {
  const half = state.courtHalves.playerA;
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
      if (point.events.some(({ kind }) => kind === "set")) {
        return `>>> GAME für ${winner} – der Satz ist entschieden`;
      }
      const { games, sets, setResults, tiebreak } = event.score;
      // From the 2nd set on the games alone do not tell how the match stands.
      const setsText = setResults.length === 0 ? "" : `, Sätze ${countPairText(sets)}`;
      const tiebreakText = tiebreak === null ? "" : " – ein Tiebreak beginnt";
      return `>>> GAME für ${winner}: Games ${countPairText(games)}${setsText}${tiebreakText}`;
    }
    case "set":
      return (
        `=== SATZ für ${PLAYER_LABEL[event.winningPlayer]}: ${setResultText(event.setResult)}, ` +
        `Sätze ${countPairText(event.score.sets)} ===`
      );
    case "changeover":
      return `--- CHANGEOVER: ${courtHalfText(point)} ---`;
    case "setBreak":
      return `--- SATZPAUSE: ${courtHalfText(point)} ---`;
    case "match":
      // The only line with the winner first instead of A:B (issue #143).
      return `*** MATCHENDE: ${finalScoreText(event.winningPlayer, event.score)} ***`;
  }
}

/**
 * The score within the game or tiebreak after the point. The events show the score after
 * the whole step (ADR 0015), so after a game-ending point it already shows the next game;
 * the line says "Game" instead and the end of a tiebreak shows its final points.
 */
function scoreAfterText({ before, state, events }: LoggedPoint): string {
  if (!events.some((event) => event.kind === "game")) {
    return pointsText(state.score);
  }
  const setEvent = events.find((event) => event.kind === "set");
  return before.score.tiebreak !== null && setEvent && setEvent.setResult.tiebreak !== null
    ? `Tiebreak ${countPairText(setEvent.setResult.tiebreak)}`
    : "Game";
}

/** The parts of a played point that its lines are made of. */
function partsOf({ events }: LoggedPoint) {
  const pointEvent = events.find((event) => event.kind === "point");
  if (pointEvent === undefined) {
    throw new Error("Invalid step result: expected a point event.");
  }
  return { shotEvents: events.filter((event) => event.kind === "shot"), pointEvent };
}

/** The first line of a point; it only tells what is known before the point is played. */
function headerText(point: LoggedPoint, detail: MatchLogDetail): string {
  const { number, before } = point;
  const start = `Punkt ${String(number)} | ${pointsText(before.score)} | Aufschlag ${PLAYER_LABEL[before.server]}`;
  if (detail === "short") {
    return start;
  }
  const { importance } = partsOf(point).pointEvent;
  const importanceLabel =
    before.score.tiebreak === null ? IMPORTANCE_LABEL : TIEBREAK_IMPORTANCE_LABEL;
  return (
    `${start}, ${serviceSideText(before.score)} | ` +
    `Wichtigkeit ${String(importance)} (${importanceLabel[importance]})`
  );
}

/** The last line of a point: who won it, how, and the score after it. */
function endingText(point: LoggedPoint, detail: MatchLogDetail): string {
  const { winningPlayer, pointEnding, shotCount } = partsOf(point).pointEvent;
  const ending = `Punkt für ${PLAYER_LABEL[winningPlayer]}: ${ENDING_LABEL[pointEnding]}`;
  const count =
    // A double fault has no rally to count.
    detail === "short" || pointEnding === "doubleFault"
      ? ""
      : ` nach ${String(shotCount)} ${shotCount === 1 ? "Schlag" : "Schlägen"}`;
  return `${ending}${count} | ${scoreAfterText(point)}`;
}

/** A shot that has been hit; `hasArrived` tells whether its flight is over. */
type ShownShot = {
  readonly event: ShotEvent;
  /** Already padded; empty for a faulty serve. */
  readonly shotNumber: string;
  readonly hasArrived: boolean;
};

/** Every shot that has been hit; what is still to come is left out. */
function shownShots(
  point: LoggedPoint,
  { hitShots, arrivedShots }: PointProgress,
): readonly ShownShot[] {
  const { shotEvents, pointEvent } = partsOf(point);
  // The engine counts the shots; faulty serves come first and get no number.
  const faults = shotEvents.length - pointEvent.shotCount;
  return shotEvents.slice(0, hitShots).map((event, index) => {
    const hasArrived = index < arrivedShots;
    // The missing number would tell that a serve is a fault while its ball is still flying.
    const hasNumber = index >= faults && (hasArrived || event.shot.kind !== "serve");
    const shotNumber = (hasNumber ? String(index - faults + 1) : "").padStart(SHOT_NUMBER_WIDTH);
    return { event, shotNumber, hasArrived };
  });
}

/** The course only: shot type, then the arrival or where a fault ended. */
function shortShotLine({ event, shotNumber, hasArrived }: ShownShot): string {
  const { opponentArrival, hittingPlayer, namedArea } = event;
  const text = `${shotNumber} ${hitterText(event)}: ${shotTypeText(event)}`;
  if (!hasArrived) {
    return text;
  }
  return opponentArrival === null
    ? `${text}, ${AREA_LABEL[namedArea]}`
    : `${text}, ${otherLabel(hittingPlayer)} erreicht ${ARRIVAL_LABEL[opponentArrival.arrivalBand]}`;
}

/** Everything up to the column with the arrival; the target only once the ball is there. */
function fullShotText({ event, shotNumber, hasArrived }: ShownShot): string {
  const { shot, ballSpeed, namedArea, result, hasBounced } = event;
  const side = shot.kind === "serve" ? "" : `${SHOT_SIDE_LABEL[shot.shotSide]} `;
  const text = `${shotNumber} ${hitterText(event)}: ${side}${shotTypeText(event)}, ${kmh(ballSpeed)}`;
  // A ball that is taken out of the air only would have touched the line.
  const lineBall = result === "lineBall" && hasBounced ? " (Linienball)" : "";
  return hasArrived ? `${text}, ${AREA_LABEL[namedArea]}${lineBall}` : text;
}

function fullShotLines(shots: readonly ShownShot[]): string[] {
  // Only lines with an arrival have a second column. It fits the lines shown so far, because
  // room for a longer one would tell that the rally goes on.
  const width = Math.max(
    0,
    ...shots
      .filter(({ event, hasArrived }) => hasArrived && event.opponentArrival !== null)
      .map((shot) => fullShotText(shot).length),
  );
  return shots.map((shot) => {
    const { opponentArrival, hittingPlayer } = shot.event;
    const text = fullShotText(shot);
    if (!shot.hasArrived) {
      return text;
    }
    return opponentArrival === null
      ? `${text} – Fehler`
      : `${text.padEnd(width)} | ${otherLabel(hittingPlayer)} ` +
          `erreicht ihn ${ARRIVAL_LABEL[opponentArrival.arrivalBand]}`;
  });
}

const WHOLE_POINT: PointProgress = { hitShots: Infinity, arrivedShots: Infinity };

/**
 * Lines of a point next to the match (docs/design/06-darstellung.md, "Textprotokoll neben dem
 * Platz"). `progress` is `null` when the point is over; until then the lines tell nothing that
 * the picture has not shown yet. The full detail is the text of `match-log` without options.
 */
export function pointLines(
  point: LoggedPoint,
  detail: MatchLogDetail,
  progress: PointProgress | null,
): string[] {
  const shots = shownShots(point, progress ?? WHOLE_POINT);
  return [
    headerText(point, detail),
    ...(detail === "short" ? shots.map(shortShotLine) : fullShotLines(shots)),
    ...(progress === null ? [endingText(point, detail)] : []),
  ];
}

/**
 * Formats a point for the tool `match-log`: a header, one line per shot with optional details,
 * and the ending. Without shots the header and the ending share one line.
 */
export function formatPoint(
  point: LoggedPoint,
  { withShots, withCoordinates }: PointLogOptions,
): string {
  const header = headerText(point, "full");
  const ending = endingText(point, "full");
  if (!withShots) {
    return `${header} | ${ending}`;
  }
  const { shotEvents } = partsOf(point);
  const lines = fullShotLines(shownShots(point, WHOLE_POINT)).flatMap((line, index) => {
    const event = shotEvents[index];
    if (event === undefined) {
      return [line];
    }
    const { intermediateValues } = event;
    const extraLines = [
      ...(withCoordinates ? [coordinatesLine(event)] : []),
      ...(intermediateValues === null ? [] : intermediateValueLines(event, intermediateValues)),
    ];
    return [line, ...extraLines.map((extraLine) => `${DETAIL_INDENT}${extraLine}`)];
  });
  return [header, ...lines, ending].join("\n");
}

/** Marker lines for everything that ended with the point (game, set, match) or follows it. */
export function markerLines(point: LoggedPoint, isLastPoint: boolean): string[] {
  return point.events.flatMap((event) => {
    // The log stops here, so there is no changeover and no set break to show any more.
    if (isLastPoint && (event.kind === "changeover" || event.kind === "setBreak")) {
      return [];
    }
    const text = markerText(event, point);
    return text === null ? [] : [text];
  });
}
