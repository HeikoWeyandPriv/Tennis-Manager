// Point log script: plays a single rally and prints it shot by shot as readable German text,
// to check the point simulation in single situations (docs/design/README.md, issue #149).
//   pnpm tool point-log [--seed N] [--spieler-a <Vorlage>] [--attribut-a slice=80] ...
import { BALANCING, createPlayer, PLAYER_TEMPLATES } from "@tennis-manager/config";
import type { PlayerTemplate } from "@tennis-manager/config";
import { createRngStreams, simulatePoint } from "@tennis-manager/engine";
import type {
  ArrivalBand,
  Coordinate,
  Handedness,
  NamedArea,
  Player,
  PlayerId,
  PointEnding,
  ServeType,
  ServiceSide,
  ShotEvent,
  ShotIntermediateValues,
  ShotSide,
  ShotType,
  SimulatedPoint,
} from "@tennis-manager/engine";
import { INVALID_SEED, isValidSeed, PLAYER_LABEL } from "./log-common.ts";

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

/** A serve that ends in the net or out does not count as a shot (issue #149). */
function isServiceFault({ shot, opponentArrival }: ShotEvent): boolean {
  return shot.kind === "serve" && opponentArrival === null;
}

/** Formats a point: a header, one line per shot with optional details, and the ending. */
export function formatPoint(
  point: SimulatedPoint,
  headerLine: string,
  { withCoordinates }: { readonly withCoordinates: boolean },
): string {
  let shotCount = 0;
  const shots = point.shotEvents.map((event) => {
    const isFault = isServiceFault(event);
    if (!isFault) {
      shotCount += 1;
    }
    const number = isFault ? "" : String(shotCount);
    return { event, text: `${number.padStart(2)} ${shotText(event)}` };
  });
  // Only lines with an arrival have a second column.
  const width = Math.max(
    0,
    ...shots.filter(({ event }) => event.opponentArrival !== null).map(({ text }) => text.length),
  );

  const lines = [headerLine, ""];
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
  const ending = `Punkt für ${PLAYER_LABEL[point.winningPlayer]}: ${ENDING_LABEL[point.pointEnding]}`;
  lines.push(
    "",
    // A double fault has no rally to count.
    point.pointEnding === "doubleFault"
      ? ending
      : `${ending} nach ${String(shotCount)} ${shotCount === 1 ? "Schlag" : "Schlägen"}`,
  );
  return lines.join("\n");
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
const SERVICE_SIDES = new Map<string, ServiceSide>([
  ["einstand", "deuce"],
  ["vorteil", "advantage"],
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
  "Aufruf: pnpm tool point-log [Optionen]",
  "  --seed <Zahl>                     Seed des Ballwechsels (Standard 1)",
  `  --spieler-a, --spieler-b <Name>   Spielervorlage: ${names(TEMPLATES)} (Standard neutral)`,
  `  --hand-a, --hand-b <Hand>         ${names(HANDS)} (Standard rechts)`,
  "  --attribut-a, --attribut-b <Name>=<Wert>",
  "                                    einzelnes Attribut ändern, mehrfach möglich, z. B. slice=80",
  "  --aufschlaeger <Spieler>          A oder B (Standard A)",
  "  --seite <Seite>                   einstand oder vorteil (Standard einstand)",
  "  --koordinaten                     Koordinaten je Schlag zeigen",
  "  --zwischenwerte                   Zwischenwerte je Schlag zeigen",
  `Attribute: ${names(ATTRIBUTES)}, ${BACKHAND_TYPE_ATTRIBUTE} (${names(BACKHAND_TYPES)})`,
].join("\n");

export type PointLogOptions = {
  readonly seed: number;
  readonly players: { readonly [P in PlayerId]: Player };
  readonly server: PlayerId;
  readonly serviceSide: ServiceSide;
  readonly withCoordinates: boolean;
  readonly withIntermediateValues: boolean;
};

const FLAGS = ["--koordinaten", "--zwischenwerte"];
const REPEATABLE = ["--attribut-a", "--attribut-b"];
const SINGLE = [
  "--seed",
  "--spieler-a",
  "--spieler-b",
  "--hand-a",
  "--hand-b",
  "--aufschlaeger",
  "--seite",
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
export function parseArgs(args: readonly string[]): PointLogOptions | string {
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
  const server = choose("--aufschlaeger", SERVERS, "playerA");
  if (server === undefined) {
    return invalid("--aufschlaeger", SERVERS);
  }
  const serviceSide = choose("--seite", SERVICE_SIDES, "deuce");
  if (serviceSide === undefined) {
    return invalid("--seite", SERVICE_SIDES);
  }
  return {
    seed,
    players: { playerA, playerB },
    server,
    serviceSide,
    withCoordinates: flags.has("--koordinaten"),
    withIntermediateValues: flags.has("--zwischenwerte"),
  };
}

/** Plays the point with the real balancing values and formats it. The server stands below. */
export function playAndFormat(options: PointLogOptions): string {
  const { seed, players, server, serviceSide, withIntermediateValues } = options;
  const point = simulatePoint(
    {
      players,
      server,
      serverHalf: "lower",
      serviceSide,
      rngStreams: createRngStreams(seed),
      withIntermediateValues,
    },
    BALANCING,
  );
  const headerLine =
    `Aufschlag ${PLAYER_LABEL[server]}, ${SERVICE_SIDE_LABEL[serviceSide]} | ` +
    `Seed ${String(seed)}`;
  return formatPoint(point, headerLine, options);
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
