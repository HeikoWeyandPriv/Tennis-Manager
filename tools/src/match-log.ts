// Match log script (Textprotokoll): plays a match with the real point simulation, up to the
// chosen stop, and prints it as readable German text: every point shot by shot (issue #172),
// or in one line per point with `--kurz` (issue #174).
// Like the app it only uses `startMatch` and `step` (ADR 0015).
//   pnpm tool match-log [--seed N] [--bis punkt|game|satz|match] [--spieler-a <Vorlage>] ...
import { BALANCING, createPlayer, PLAYER_TEMPLATES } from "@tennis-manager/config";
import type { PlayerTemplate } from "@tennis-manager/config";
import {
  formatPoint,
  INVALID_SEED_TEXT,
  markerLines,
  matchLogHeader,
  parseSeed,
} from "@tennis-manager/match-text";
import type { LoggedPoint, PointLogOptions } from "@tennis-manager/match-text";
import { STANDARD_SCORING_FORMAT, startMatch, step } from "@tennis-manager/engine";
import type { Handedness, MatchState, Player, PlayerId } from "@tennis-manager/engine";

/** One line per point needs no blank lines in between; the indent sets the markers apart. */
const LONG_LAYOUT = { separator: "\n\n", markerIndent: "" };
const SHORT_LAYOUT = { separator: "\n", markerIndent: " ".repeat(4) };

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
  `  --bis <Stopp>                     Ende des Protokolls: ${names(STOPS)} (Standard game)`,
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

export type MatchLogOptions = PointLogOptions & {
  readonly seed: number;
  readonly players: { readonly [P in PlayerId]: Player };
  /** `null`: the coin toss of the engine decides. */
  readonly firstServer: PlayerId | null;
  readonly stop: LogStop;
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

  const seed = parseSeed(values.get("--seed")?.[0] ?? "1");
  if (seed === null) {
    return INVALID_SEED_TEXT;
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
    const { state, events } = step(before, { kind: "playPoint", withIntermediateValues });
    points.push({ number: points.length + 1, before, state, events });
    if (events.some((event) => event.kind === stop)) {
      return points;
    }
    before = state;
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
  return `${matchLogHeader(seed, initialState.server)}\n\n${blocks.join(separator)}`;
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
