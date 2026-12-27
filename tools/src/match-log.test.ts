import { afterEach, describe, expect, it, vi } from "vitest";
import { BALANCING, createPlayer, PLAYER_TEMPLATES } from "@tennis-manager/config";
import type {
  ArrivalBand,
  Coordinate,
  HitShot,
  MatchEvent,
  MatchScore,
  MatchState,
  NamedArea,
  PlayerId,
  PlayerMovement,
  PointEnding,
  ShotEvent,
  ShotIntermediateValues,
} from "@tennis-manager/engine";
import { STANDARD_SCORING_FORMAT, startMatch, step } from "@tennis-manager/engine";
import { formatPoint, main, markerLines, parseArgs, playAndFormat } from "./match-log.ts";
import type { MatchLogOptions } from "./match-log.ts";

const FIRST_SERVE: HitShot = { kind: "serve", serveType: "power", serveNumber: 1 };
const SECOND_SERVE: HitShot = { kind: "serve", serveType: "kick", serveNumber: 2 };
const RALLY_SHOT: HitShot = { kind: "rally", shotType: "topspin", shotSide: "forehand" };

function standingAt(position: Coordinate): PlayerMovement {
  return { from: position, to: position, startTime: 0, endTime: 0 };
}

/** A ball in the field; 25 m/s are 90 km/h. */
function landed(changes: Partial<ShotEvent> = {}, arrivalBand: ArrivalBand = "barely"): ShotEvent {
  return {
    kind: "shot",
    hittingPlayer: "playerA",
    shot: RALLY_SHOT,
    contactPoint: { x: 1, y: -120 },
    ballSpeed: 25,
    flightTime: 1,
    result: "in",
    namedArea: "deepLeft",
    bouncePoint: { x: -20, y: 100 },
    hasBounced: true,
    netSpot: null,
    opponentArrival: { optimalHitPoint: { x: -25, y: 125 }, arrivalBand },
    movements: { playerA: standingAt({ x: 1, y: -120 }), playerB: standingAt({ x: -14, y: 125 }) },
    intermediateValues: null,
    ...changes,
  };
}

function missed(result: "net" | "outClose" | "outFar", changes: Partial<ShotEvent> = {}) {
  const isNet = result === "net";
  return landed({
    result,
    namedArea: result,
    bouncePoint: isNet ? null : { x: -20, y: 121 },
    hasBounced: !isNet,
    netSpot: isNet ? { x: -3, y: 0 } : null,
    opponentArrival: null,
    movements: { playerA: standingAt({ x: 1, y: -120 }), playerB: standingAt({ x: 0, y: 119 }) },
    ...changes,
  });
}

const NEUTRAL = createPlayer(PLAYER_TEMPLATES.neutral, "right");

function newMatch(seed = 1): MatchState {
  return startMatch({
    scoringFormat: STANDARD_SCORING_FORMAT,
    players: { playerA: NEUTRAL, playerB: NEUTRAL },
    balancing: BALANCING,
    seed,
    firstServer: "playerA",
  });
}

const pair = (playerA: number, playerB: number) => ({ playerA, playerB });

/** The score at the match start with changes. */
function scoreWith(changes: Partial<MatchScore> = {}): MatchScore {
  return { ...newMatch().score, ...changes };
}

/** A tiebreak at the given points, which A served first. */
function tiebreakAt(playerA: number, playerB: number): Partial<MatchScore> {
  const points = pair(playerA, playerB);
  return { games: pair(6, 6), tiebreak: { points, firstServer: "playerA" } };
}

type GivenPoint = {
  readonly shotEvents?: readonly ShotEvent[];
  readonly shotCount?: number;
  readonly pointEnding?: PointEnding;
  readonly importance?: 0 | 1 | 2 | 3 | 4 | 5;
  readonly winningPlayer?: PlayerId;
  readonly server?: PlayerId;
  readonly scoreBefore?: Partial<MatchScore>;
  readonly scoreAfter?: Partial<MatchScore>;
  readonly laterEvents?: readonly MatchEvent[];
  readonly withShots?: boolean;
  readonly withCoordinates?: boolean;
};

/** Lines of a point with the given content; everything left out is a plain first point. */
function linesOfPoint(given: GivenPoint): string[] {
  const { shotEvents = [landed()], shotCount = shotEvents.length, laterEvents = [] } = given;
  const { pointEnding = "winner", importance = 0, winningPlayer = "playerA" } = given;
  const state = newMatch();
  const before = {
    ...state,
    server: given.server ?? "playerA",
    score: scoreWith(given.scoreBefore),
  };
  const score = scoreWith(given.scoreAfter ?? { points: pair(1, 0) });
  const events: MatchEvent[] = [
    ...shotEvents,
    { kind: "point", winningPlayer, score, importance, pointEnding, shotCount },
    ...laterEvents,
  ];
  return formatPoint(
    { number: 7, before, result: { state: { ...state, score }, events } },
    { withShots: given.withShots ?? true, withCoordinates: given.withCoordinates ?? false },
  ).split("\n");
}

const linesOf = (shotEvents: readonly ShotEvent[]): string[] => linesOfPoint({ shotEvents });

function optionsFor(...args: string[]): MatchLogOptions {
  const options = parseArgs(args);
  if (typeof options === "string") {
    throw new Error(options);
  }
  return options;
}

describe("match log: shots of a point", () => {
  it.each([
    ["shortLeft", "kurz links"],
    ["shortCenter", "kurz Mitte"],
    ["shortRight", "kurz rechts"],
    ["middleLeft", "mittel links"],
    ["middleCenter", "mittel Mitte"],
    ["middleRight", "mittel rechts"],
    ["deepLeft", "tief links"],
    ["deepCenter", "tief Mitte"],
    ["deepRight", "tief rechts"],
  ] as const satisfies readonly (readonly [NamedArea, string])[])(
    "names the area %s",
    (namedArea, text) => {
      expect(linesOf([landed({ namedArea })])[1]).toBe(
        ` 1 A: Vorhand Topspin, 90 km/h, ${text} | B erreicht ihn knapp`,
      );
    },
  );

  it("marks a line ball", () => {
    expect(linesOf([landed({ result: "lineBall" })])[1]).toContain("tief links (Linienball) |");
  });

  it.each([
    ["net", "Netz"],
    ["outClose", "Aus knapp"],
    ["outFar", "Aus weit"],
  ] as const)("names the error %s", (result, text) => {
    expect(linesOf([missed(result)])[1]).toBe(` 1 A: Vorhand Topspin, 90 km/h, ${text} – Fehler`);
  });

  it.each([
    ["comfortable", "bequem"],
    ["underPressure", "unter Druck"],
    ["barely", "knapp"],
    ["missed", "nicht"],
  ] as const)("describes the arrival %s", (band, text) => {
    expect(linesOf([landed({}, band)])[1]).toMatch(new RegExp(`\\| B erreicht ihn ${text}$`));
    expect(linesOf([landed({ hittingPlayer: "playerB" }, band)])[1]).toMatch(
      new RegExp(`\\| A erreicht ihn ${text}$`),
    );
  });

  it.each([
    [{ kind: "rally", shotType: "power", shotSide: "backhand" }, "A: Rückhand Power"],
    [{ kind: "rally", shotType: "slice", shotSide: "forehand" }, "A: Vorhand Slice"],
    [{ kind: "rally", shotType: "dropShot", shotSide: "forehand" }, "A: Vorhand Stop"],
    [{ kind: "rally", shotType: "lob", shotSide: "backhand" }, "A: Rückhand Lob"],
    [FIRST_SERVE, "1. Aufschlag A: Power"],
    [SECOND_SERVE, "2. Aufschlag A: Kick"],
    [{ kind: "serve", serveType: "slice", serveNumber: 1 }, "1. Aufschlag A: Slice"],
  ] as const satisfies readonly (readonly [HitShot, string])[])(
    "names the shot %o",
    (shot, text) => {
      expect(linesOf([landed({ shot })])[1]).toContain(` 1 ${text}, 90 km/h`);
    },
  );

  it.each([
    ["winner", "Winner nach 2 Schlägen"],
    ["forcedError", "Erzwungener Fehler nach 2 Schlägen"],
    ["unforcedError", "Unerzwungener Fehler nach 2 Schlägen"],
  ] as const)("names the ending %s", (pointEnding, text) => {
    const shotEvents = [landed({ shot: FIRST_SERVE }), landed()];
    expect(linesOfPoint({ shotEvents, pointEnding }).at(-1)).toBe(`Punkt für A: ${text} | 15:0`);
  });

  it("names an ace", () => {
    const shotEvents = [landed({ shot: FIRST_SERVE }, "missed")];
    expect(linesOfPoint({ shotEvents, pointEnding: "ace" }).at(-1)).toBe(
      "Punkt für A: Ass nach 1 Schlag | 15:0",
    );
  });

  it("gives faulty serves no number and names a double fault", () => {
    const fault = missed("net", { shot: FIRST_SERVE });
    const doubleFault = [fault, missed("outFar", { shot: SECOND_SERVE })];
    expect(
      linesOfPoint({ shotEvents: doubleFault, shotCount: 0, pointEnding: "doubleFault" }).slice(1),
    ).toEqual([
      "   1. Aufschlag A: Power, 90 km/h, Netz – Fehler",
      "   2. Aufschlag A: Kick, 90 km/h, Aus weit – Fehler",
      "Punkt für A: Doppelfehler | 15:0",
    ]);
    const secondServeIn = [fault, landed({ shot: SECOND_SERVE }), landed()];
    const lines = linesOfPoint({ shotEvents: secondServeIn, shotCount: 2 });
    expect(lines.slice(1, -1).map((line) => line.slice(0, 5))).toEqual(["   1.", " 1 2.", " 2 A:"]);
    expect(lines.at(-1)).toBe("Punkt für A: Winner nach 2 Schlägen | 15:0");
  });

  it("shows the coordinates that belong to the result", () => {
    const lines = linesOfPoint({
      shotEvents: [landed(), missed("outClose"), missed("net")],
      withCoordinates: true,
    });
    expect(lines.filter((line) => line.startsWith("      "))).toEqual([
      "      Kontaktpunkt (1, -120), Aufsetzpunkt (-20, 100), optimaler Schlagort (-25, 125), Endposition B (-14, 125)",
      "      Kontaktpunkt (1, -120), Aufsetzpunkt (-20, 121), Endposition B (0, 119)",
      "      Kontaktpunkt (1, -120), Netzstelle (-3, 0), Endposition B (0, 119)",
    ]);
  });
});

describe("match log: header and score of a point", () => {
  it.each([
    ["playerA", "A", pair(1, 0), "15:0"],
    ["playerB", "B", pair(0, 1), "0:15"],
  ] as const)("names the winner %s of the point", (winningPlayer, label, points, text) => {
    expect(linesOfPoint({ winningPlayer, scoreAfter: { points } }).at(-1)).toBe(
      `Punkt für ${label}: Winner nach 1 Schlag | ${text}`,
    );
  });

  it.each([
    [[0, 0], "0:0", "Einstandseite"],
    [[1, 0], "15:0", "Vorteilseite"],
    [[2, 1], "30:15", "Vorteilseite"],
    [[2, 2], "30:30", "Einstandseite"],
    [[3, 2], "40:30", "Vorteilseite"],
    [[2, 3], "30:40", "Vorteilseite"],
    [[0, 3], "0:40", "Vorteilseite"],
    [[3, 3], "Einstand", "Einstandseite"],
    [[4, 3], "Vorteil A", "Vorteilseite"],
    [[3, 4], "Vorteil B", "Vorteilseite"],
  ] as const)("shows the score %j before the point as %s", ([a, b], text, side) => {
    const [header] = linesOfPoint({ scoreBefore: { points: pair(a, b) }, server: "playerB" });
    expect(header).toBe(
      `Punkt 7 | ${text} | Aufschlag B, ${side} | Wichtigkeit 0 (normaler Punkt)`,
    );
  });

  it.each([
    [1, "Einstand oder 30:30"],
    [2, "Spielball"],
    [3, "Breakball"],
    [4, "Satzball"],
    [5, "Matchball"],
  ] as const)("names the importance %d", (importance, text) => {
    expect(linesOfPoint({ importance })[0]).toMatch(
      new RegExp(`\\| Wichtigkeit ${String(importance)} \\(${text}\\)$`),
    );
  });

  it.each([
    [2, "Tiebreak-Punkt"],
    [3, "Tiebreak-Gleichstand"],
    [4, "Satzball"],
  ] as const)("names the importance %d in a tiebreak", (importance, text) => {
    const given = { importance, scoreBefore: tiebreakAt(3, 2), scoreAfter: tiebreakAt(4, 2) };
    const lines = linesOfPoint(given);
    expect(lines[0]).toBe(
      `Punkt 7 | Tiebreak 3:2 | Aufschlag A, Vorteilseite | Wichtigkeit ${String(importance)} (${text})`,
    );
    expect(lines.at(-1)).toMatch(/ \| Tiebreak 4:2$/);
  });

  it("shows Game at the end of a game and the final points at the end of a tiebreak", () => {
    const game = { kind: "game", winningPlayer: "playerA", score: scoreWith() } as const;
    expect(linesOfPoint({ laterEvents: [game] }).at(-1)).toMatch(/ \| Game$/);
    const setResult = {
      winningPlayer: "playerA",
      games: pair(7, 6),
      tiebreak: pair(11, 9),
    } as const;
    const set = { kind: "set", winningPlayer: "playerA", score: scoreWith(), setResult } as const;
    const laterEvents = [game, set];
    const scoreBefore = tiebreakAt(10, 9);
    expect(linesOfPoint({ scoreBefore, laterEvents }).at(-1)).toMatch(/ \| Tiebreak 11:9$/);
  });
});

describe("match log: short form of a point", () => {
  it("shows header and ending in one line, without the shots", () => {
    expect(linesOfPoint({ withShots: false, winningPlayer: "playerB" })).toEqual([
      "Punkt 7 | 0:0 | Aufschlag A, Einstandseite | Wichtigkeit 0 (normaler Punkt) | " +
        "Punkt für B: Winner nach 1 Schlag | 15:0",
    ]);
  });
});

describe("match log: marker lines", () => {
  const winningPlayer = "playerA";
  const game = (score: MatchScore): MatchEvent => ({ kind: "game", winningPlayer, score });
  const A_BELOW = { playerA: "lower", playerB: "upper" } as const;
  const A_ABOVE = { playerA: "upper", playerB: "lower" } as const;

  /** Marker lines of a point with the given events and court halves before and after it. */
  function markersOf(
    events: readonly MatchEvent[],
    isLastPoint: boolean,
    [halvesBefore, halvesAfter]: readonly [MatchState["courtHalves"], MatchState["courtHalves"]] = [
      A_BELOW,
      A_BELOW,
    ],
  ): string[] {
    const before = { ...newMatch(), courtHalves: halvesBefore };
    const state = { ...before, courtHalves: halvesAfter };
    return markerLines({ number: 7, before, result: { state, events } }, isLastPoint);
  }

  it("shows the games after a game, and the start of a tiebreak", () => {
    expect(markersOf([game(scoreWith({ games: pair(2, 1) }))], false)).toEqual([
      ">>> GAME für A: Games 2:1",
    ]);
    expect(markersOf([game(scoreWith(tiebreakAt(0, 0)))], false)).toEqual([
      ">>> GAME für A: Games 6:6 – ein Tiebreak beginnt",
    ]);
  });

  it("shows the sets after a game once a set is over, in the order A:B", () => {
    const setResult = { winningPlayer: "playerB", games: pair(3, 6), tiebreak: null } as const;
    const later = { sets: pair(0, 1), setResults: [setResult] };
    expect(markersOf([game(scoreWith({ games: pair(2, 1), ...later }))], false)).toEqual([
      ">>> GAME für A: Games 2:1, Sätze 0:1",
    ]);
    expect(markersOf([game(scoreWith({ ...tiebreakAt(0, 0), ...later }))], false)).toEqual([
      ">>> GAME für A: Games 6:6, Sätze 0:1 – ein Tiebreak beginnt",
    ]);
  });

  it("shows set, set break and match end with the points of the tiebreak loser", () => {
    const first = { winningPlayer: "playerB", games: pair(6, 7), tiebreak: pair(5, 7) } as const;
    const second = { winningPlayer, games: pair(6, 4), tiebreak: null } as const;
    const score = scoreWith({ sets: pair(1, 1), setResults: [first, second] });
    const set: MatchEvent = { kind: "set", winningPlayer, score, setResult: second };
    expect(markersOf([game(score), set, { kind: "setBreak", score }], false)).toEqual([
      ">>> GAME für A – der Satz ist entschieden",
      "=== SATZ für A: 6:4, Sätze 1:1 ===",
      "--- SATZPAUSE: kein Seitenwechsel ---",
    ]);
    expect(markersOf([{ kind: "match", winningPlayer, score }], true)).toEqual([
      "*** MATCHENDE: A gewinnt 1:1 (6:7 (5), 6:4) ***",
    ]);
  });

  it("names player B as winner; only the match end has the winner first instead of A:B", () => {
    const winner = { winningPlayer: "playerB" } as const;
    const first = { ...winner, games: pair(5, 7), tiebreak: null };
    const second = { ...winner, games: pair(6, 7), tiebreak: pair(4, 7) };
    const score = scoreWith({ sets: pair(0, 2), setResults: [first, second] });
    const events: MatchEvent[] = [
      { kind: "game", ...winner, score },
      { kind: "set", ...winner, score, setResult: second },
      { kind: "match", ...winner, score },
    ];
    expect(markersOf(events, true)).toEqual([
      ">>> GAME für B – der Satz ist entschieden",
      "=== SATZ für B: 6:7 (4), Sätze 0:2 ===",
      "*** MATCHENDE: B gewinnt 2:0 (7:5, 7:6 (4)) ***",
    ]);
  });

  it("shows a changeover or set break only if the log goes on, nothing for shots and the point", () => {
    const score = scoreWith();
    const point = { kind: "point", winningPlayer, score, importance: 0, shotCount: 1 } as const;
    const events: MatchEvent[] = [
      landed(),
      { ...point, pointEnding: "ace" },
      { kind: "changeover", score },
    ];
    expect(markersOf(events, false, [A_BELOW, A_ABOVE])).toEqual([
      "--- CHANGEOVER: Seitenwechsel, A jetzt oben ---",
    ]);
    expect(markersOf(events, false, [A_ABOVE, A_BELOW])).toEqual([
      "--- CHANGEOVER: Seitenwechsel, A jetzt unten ---",
    ]);
    expect(markersOf([{ kind: "setBreak", score }], false, [A_BELOW, A_ABOVE])).toEqual([
      "--- SATZPAUSE: Seitenwechsel, A jetzt oben ---",
    ]);
    expect(markersOf(events, true)).toEqual([]);
    expect(markersOf([{ kind: "setBreak", score }], true)).toEqual([]);
  });
});

describe("match log: whole output", () => {
  it("prints a service game (issue #172)", () => {
    // Changes with the balancing values; then check the new text and replace it.
    expect(playAndFormat(optionsFor("--seed", "4", "--aufschlaeger", "A"))).toBe(
      [
        "Match-Seed 4 | Erster Aufschläger: A",
        "",
        "Punkt 1 | 0:0 | Aufschlag A, Einstandseite | Wichtigkeit 0 (normaler Punkt)",
        " 1 1. Aufschlag A: Power, 180 km/h, mittel Mitte | B erreicht ihn unter Druck",
        " 2 B: Rückhand Slice, 76 km/h, tief Mitte        | A erreicht ihn bequem",
        " 3 A: Rückhand Lob, 50 km/h, tief links          | B erreicht ihn bequem",
        " 4 B: Vorhand Topspin, 94 km/h, Netz – Fehler",
        "Punkt für A: Unerzwungener Fehler nach 4 Schlägen | 15:0",
        "",
        "Punkt 2 | 15:0 | Aufschlag A, Vorteilseite | Wichtigkeit 0 (normaler Punkt)",
        "   1. Aufschlag A: Power, 180 km/h, Aus knapp – Fehler",
        " 1 2. Aufschlag A: Slice, 145 km/h, mittel Mitte | B erreicht ihn bequem",
        " 2 B: Vorhand Slice, 76 km/h, tief links         | A erreicht ihn bequem",
        " 3 A: Vorhand Stop, 40 km/h, kurz links          | B erreicht ihn nicht",
        "Punkt für A: Winner nach 3 Schlägen | 30:0",
        "",
        "Punkt 3 | 30:0 | Aufschlag A, Einstandseite | Wichtigkeit 0 (normaler Punkt)",
        " 1 1. Aufschlag A: Power, 180 km/h, mittel links | B erreicht ihn knapp",
        " 2 B: Vorhand Lob, 50 km/h, tief Mitte           | A erreicht ihn bequem",
        " 3 A: Vorhand Slice, 76 km/h, tief links         | B erreicht ihn bequem",
        " 4 B: Vorhand Topspin, 94 km/h, tief links       | A erreicht ihn knapp",
        " 5 A: Vorhand Topspin, 94 km/h, tief Mitte       | B erreicht ihn bequem",
        " 6 B: Vorhand Slice, 76 km/h, tief links         | A erreicht ihn bequem",
        " 7 A: Vorhand Power, 122 km/h, tief links        | B erreicht ihn nicht",
        "Punkt für A: Winner nach 7 Schlägen | 40:0",
        "",
        "Punkt 4 | 40:0 | Aufschlag A, Vorteilseite | Wichtigkeit 2 (Spielball)",
        "   1. Aufschlag A: Kick, 139 km/h, Aus knapp – Fehler",
        " 1 2. Aufschlag A: Kick, 134 km/h, mittel rechts | B erreicht ihn unter Druck",
        " 2 B: Rückhand Topspin, 94 km/h, tief Mitte      | A erreicht ihn bequem",
        " 3 A: Rückhand Power, 123 km/h, tief rechts      | B erreicht ihn knapp",
        " 4 B: Rückhand Topspin, 94 km/h, Aus weit – Fehler",
        "Punkt für A: Erzwungener Fehler nach 4 Schlägen | Game",
        "",
        ">>> GAME für A: Games 1:0",
      ].join("\n"),
    );
  });

  it("stops after the first point on request, with the same course", () => {
    const game = playAndFormat(optionsFor("--seed", "4"));
    const point = playAndFormat(optionsFor("--seed", "4", "--bis", "punkt"));
    expect(point.match(/^Punkt \d/gm)).toHaveLength(1);
    expect(point).not.toContain("GAME");
    expect(game.startsWith(`${point}\n\nPunkt 2 | `)).toBe(true);
  });

  it("carries the score from point to point and ends with the first game", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const lines = playAndFormat(optionsFor("--seed", String(seed))).split("\n");
      const before = lines.filter((line) => /^Punkt \d/.test(line)).map((l) => l.split(" | ")[1]);
      const after = lines.filter((line) => /^Punkt für/.test(line)).map((l) => l.split(" | ")[1]);
      expect(before).toEqual(["0:0", ...after.slice(0, -1)]);
      expect(after.at(-1)).toBe("Game");
      expect(lines.at(-1)).toMatch(/^>>> GAME für (A: Games 1:0|B: Games 0:1)$/);
    }
  });

  it("names the side and the half from which the engine really serves, over a whole match", () => {
    // The log derives the side from the score itself; the contact point shows the real one.
    // From his own view the server stands right of the center on the deuce side, so the sign
    // of x is turned for the player above. The changeover lines say who stands where.
    const seen = new Set<string>();
    for (let seed = 1; seed <= 20; seed += 1) {
      const text = playAndFormat(
        optionsFor("--seed", String(seed), "--bis", "match", "--koordinaten"),
      );
      const places = text.matchAll(
        /A jetzt (unten|oben)|\| (Tiebreak )?\S+ \| Aufschlag ([AB]), (\S+) \|.*\n.*\n +Kontaktpunkt \((-?)\d+, (-?)/g,
      );
      let isABelow = true;
      for (const [, half, tiebreak = "", server = "", side = "", signX, signY] of places) {
        if (half !== undefined) {
          expect(half === "unten").toBe(!isABelow);
          isABelow = !isABelow;
          continue;
        }
        const isServerBelow = (server === "A") === isABelow;
        expect(signY).toBe(isServerBelow ? "-" : "");
        const isRight = isServerBelow === (signX === "");
        expect(side).toBe(isRight ? "Einstandseite" : "Vorteilseite");
        seen.add([tiebreak, server, side, isServerBelow].join());
      }
    }
    expect(seen.size).toBe(16);
  });

  // Changes with the balancing values; then choose seeds with such sets again.
  it.each([
    { seed: "3", games: [6, 4], tiebreak: null },
    { seed: "15", games: [6, 7], tiebreak: [2, 7] },
  ])("prints one set on request: $games", ({ seed, games, tiebreak }) => {
    const text = playAndFormat(optionsFor("--seed", seed, "--bis", "satz"));
    const lines = text.split("\n").filter((line) => line !== "");
    const count = (start: string): number => lines.filter((line) => line.startsWith(start)).length;
    const numberOfGames = games[0]! + games[1]!;
    const winner = games[0]! > games[1]! ? "A" : "B";

    expect(lines.slice(-2)).toEqual([
      `>>> GAME für ${winner} – der Satz ist entschieden`,
      `=== SATZ für ${winner}: ${games.join(":")}${tiebreak === null ? "" : " (2)"}, ` +
        `Sätze ${winner === "A" ? "1:0" : "0:1"} ===`,
    ]);
    expect(count(">>> GAME")).toBe(numberOfGames);
    expect(count("=== SATZ")).toBe(1);
    expect(text.includes("– ein Tiebreak beginnt")).toBe(tiebreak !== null);

    // Changeovers after games 1, 3, 5, ... and after 6 tiebreak points, not at the set end.
    const beforeChangeover = lines.flatMap((line, index) =>
      line.startsWith("--- CHANGEOVER") ? [lines[index - 1]!] : [],
    );
    const gamesAt = beforeChangeover.flatMap((line) => {
      const [, a, b] = /Games (\d):(\d)/.exec(line) ?? [];
      return a === undefined ? [] : [Number(a) + Number(b)];
    });
    expect(gamesAt).toEqual([1, 3, 5, 7, 9, 11].filter((game) => game < numberOfGames));
    expect(beforeChangeover.slice(gamesAt.length)).toEqual(
      tiebreak === null ? [] : [expect.stringMatching(/\| Tiebreak 2:4$/)],
    );
  });

  // Changes with the balancing values; then choose seeds with such matches again.
  it.each([
    { seed: "3", end: "A gewinnt 2:0 (6:4, 6:1)", setBreaks: ["kein Seitenwechsel"] },
    {
      seed: "13",
      end: "A gewinnt 2:1 (6:7 (7), 6:2, 6:4)",
      setBreaks: ["Seitenwechsel, A jetzt oben", "kein Seitenwechsel"],
    },
    {
      seed: "42",
      end: "B gewinnt 2:0 (7:6 (3), 6:4)",
      setBreaks: ["Seitenwechsel, A jetzt unten"],
    },
    {
      seed: "38",
      end: "B gewinnt 2:1 (7:6 (6), 3:6, 6:3)",
      setBreaks: ["Seitenwechsel, A jetzt oben", "Seitenwechsel, A jetzt unten"],
    },
  ])("prints a whole match on request: $end", ({ seed, end, setBreaks }) => {
    const lines = playAndFormat(optionsFor("--seed", seed, "--bis", "match")).split("\n");
    expect(lines.at(-1)).toBe(`*** MATCHENDE: ${end} ***`);
    expect(lines.filter((line) => line.startsWith("--- SATZPAUSE"))).toEqual(
      setBreaks.map((text) => `--- SATZPAUSE: ${text} ---`),
    );
  });

  describe("over whole matches", () => {
    const SEEDS = Array.from({ length: 10 }, (_, index) => index + 1);
    const LABEL = { playerA: "A", playerB: "B" } as const;

    /** The log of a match with the default players, and what the engine plays for it. */
    function matchWith(seed: number) {
      const options = optionsFor("--seed", String(seed), "--bis", "match");
      let state = startMatch({
        scoringFormat: STANDARD_SCORING_FORMAT,
        players: options.players,
        balancing: BALANCING,
        seed,
      });
      const servers: PlayerId[] = [];
      const events: MatchEvent[] = [];
      while (events.at(-1)?.kind !== "match") {
        servers.push(state.server);
        const result = step(state, { kind: "playPoint" });
        events.push(...result.events);
        state = result.state;
      }
      return { text: playAndFormat(options), servers, events };
    }

    /** The first group of every match of the pattern. */
    const allOf = (text: string, pattern: RegExp): (string | undefined)[] =>
      [...text.matchAll(pattern)].map(([, group]) => group);

    it.each(SEEDS)("numbers the points and names server and winner, seed %d", (seed) => {
      const { text, servers, events } = matchWith(seed);
      const winners = events.flatMap((event) =>
        event.kind === "point" ? [LABEL[event.winningPlayer]] : [],
      );
      expect(allOf(text, /^Punkt (\d+) \|/gm)).toEqual(servers.map((_, i) => String(i + 1)));
      expect(allOf(text, /\| Aufschlag ([AB]),/g)).toEqual(servers.map((id) => LABEL[id]));
      expect(allOf(text, /^Punkt für ([AB]):/gm)).toEqual(winners);
    });

    it.each(SEEDS)("shows every shot and one marker per event in order, seed %d", (seed) => {
      const { text, events } = matchWith(seed);
      const hitters = events.flatMap((event) =>
        event.kind === "shot" ? [LABEL[event.hittingPlayer]] : [],
      );
      expect(allOf(text, /^[ \d]{2} .*?([AB]): .* km\/h/gm)).toEqual(hitters);
      const marker = {
        shot: null,
        point: null,
        game: "GAME",
        set: "SATZ",
        changeover: "CHANGEOVER",
        setBreak: "SATZPAUSE",
        match: "MATCHENDE",
      } as const;
      expect(allOf(text, /^(?:>>>|===|---|\*\*\*) ([A-Z]+)/gm)).toEqual(
        events.flatMap(({ kind }) => marker[kind] ?? []),
      );
    });

    it.each(SEEDS)("carries points and sets on, seed %d", (seed) => {
      const { text } = matchWith(seed);
      let nextPoints = "0:0";
      let setsText = "";
      for (const line of text.split("\n")) {
        const [, before] = /^Punkt \d+ \| ([^|]+) \|/.exec(line) ?? [];
        const [, after] = /^Punkt für .* \| (.+)$/.exec(line) ?? [];
        const [, sets] = /^=== SATZ .*(, Sätze \d:\d) ===$/.exec(line) ?? [];
        if (before !== undefined) {
          expect(before).toBe(nextPoints);
        } else if (after !== undefined) {
          // "Game" and the final points of a tiebreak are replaced by the game marker below.
          expect(after === "Game" && nextPoints.startsWith("Tiebreak")).toBe(false);
          nextPoints = after;
        } else if (line.startsWith(">>> GAME")) {
          nextPoints = line.endsWith("ein Tiebreak beginnt") ? "Tiebreak 0:0" : "0:0";
          expect(line).toMatch(
            new RegExp(`(Games \\d:\\d${setsText}( – ein Tiebreak beginnt)?|entschieden)$`),
          );
        } else if (sets !== undefined) {
          setsText = sets;
        }
      }
      expect(setsText).toMatch(/2/);
    });

    it("covers tiebreaks in the first and in later sets", () => {
      // If this fails after a change of the balancing values, choose other seeds.
      const texts = SEEDS.map((seed) => matchWith(seed).text);
      expect(texts.some((text) => /Games 6:6 – ein Tiebreak/.test(text))).toBe(true);
      expect(texts.some((text) => /Games 6:6, Sätze \d:\d – ein Tiebreak/.test(text))).toBe(true);
    });
  });

  it("names the first server of the match and sets markers apart from the points", () => {
    // Seed 3: A serves first and B serves the last game of the set (6:4).
    const text = playAndFormat(optionsFor("--seed", "3", "--bis", "satz"));
    expect(text).toMatch(/^Match-Seed 3 \| Erster Aufschläger: A\n\nPunkt 1 \|/);
    expect(text.match(/Aufschlag ([AB]),/g)?.at(-1)).toBe("Aufschlag B,");
    // Markers of the same point stand together, with a blank line before and after them.
    expect(text).toMatch(
      /\| Game\n\n>>> GAME für A: Games 1:0\n--- CHANGEOVER: Seitenwechsel, A jetzt oben ---\n\nPunkt \d/,
    );
  });

  it("shortens every point to its first and last line and keeps the markers", () => {
    for (const args of [["--bis", "punkt"], [], ["--seed", "3", "--bis", "match"]]) {
      const [header = "", ...lines] = playAndFormat(optionsFor(...args)).split("\n");
      const expected = [header, ""];
      for (const line of lines) {
        if (/^Punkt \d/.test(line) || /^(>>>|---|===|\*\*\*)/.test(line)) {
          expected.push(line.startsWith("Punkt") ? line : `    ${line}`);
        } else if (line.startsWith("Punkt für")) {
          expected.push(`${expected.pop() ?? ""} | ${line}`);
        }
      }
      expect(playAndFormat(optionsFor(...args, "--kurz")).split("\n")).toEqual(expected);
    }
  });

  it("lets the coin toss of the seed choose the first server unless it is given", () => {
    const serverOf = (...args: string[]): string | undefined => {
      const [header, , firstPoint] = playAndFormat(optionsFor(...args, "--bis", "punkt")).split(
        "\n",
      );
      const server = header?.at(-1);
      expect(firstPoint).toContain(`| Aufschlag ${server ?? ""}, Einstandseite |`);
      return server;
    };
    const seeds = Array.from({ length: 20 }, (_, index) => String(index));
    for (const seed of seeds) {
      const { server } = startMatch({
        scoringFormat: STANDARD_SCORING_FORMAT,
        players: optionsFor().players,
        balancing: BALANCING,
        seed: Number(seed),
      });
      expect(serverOf("--seed", seed)).toBe(server === "playerA" ? "A" : "B");
      expect(serverOf("--seed", seed, "--aufschlaeger", "A")).toBe("A");
      expect(serverOf("--seed", seed, "--aufschlaeger", "B")).toBe("B");
    }
    expect(new Set(seeds.map((seed) => serverOf("--seed", seed))).size).toBe(2);
  });
});

describe("match log with details", () => {
  const isDetail = (line: string): boolean => line.startsWith("      ");
  const plain = playAndFormat(optionsFor()).split("\n");

  it("keeps the course and adds only indented lines", () => {
    for (const args of [["--koordinaten"], ["--zwischenwerte"]]) {
      const lines = playAndFormat(optionsFor(...args)).split("\n");
      expect(lines.filter((line) => !isDetail(line))).toEqual(plain);
      expect(lines.some(isDetail)).toBe(true);
    }
  });

  it("shows all intermediate values of a shot", () => {
    const lines = playAndFormat(optionsFor("--zwischenwerte")).split("\n");
    const start = lines.findIndex((line) => line.startsWith(" 2 B:"));
    const number = String.raw`-?\d+,\d+`;
    const shotChoice = (label: string): string =>
      `Schlagwahl ${label}: Schlagmix \\d+ %, persönlicher Anspruch ${number}, ` +
      `Machbarkeit ${number} %, Eignung ${number}, Anteil ${number} %`;
    const expected = [
      ...["Power", "Topspin", "Slice", "Stop", "Lob"].map(shotChoice),
      `Zielwahl: Vorhandseite ${number} %, Rückhandseite ${number} %, gewählt (Vor|Rück)handseite, ` +
        `Linienabstand ${number} dm, Zielpunkt \\(-?\\d+, -?\\d+\\)`,
      `Ausführung Netz: Fähigkeit ${number} \\+ Sicherheit ${number} = ${number}, ` +
        `Zuschlag \\+${number} %, Ergebnis ${number} %`,
      `Ausführung Streuung: Ankunftsqualität ${number} \\+ Fähigkeit ${number} = ${number}, ` +
        `Zuschlag ×${number}, Ergebnis ${number} dm`,
      `Ausführung Geschwindigkeit: Risiko ${number} \\+ Fähigkeit ${number} = ${number}, ` +
        `Ergebnis ${number} m/s, Flugzeit ${number} s`,
      `Ankunft A: (Vor|Rück)hand, Reaktionszeit ${number} s, Laufgeschwindigkeit ${number} m/s, ` +
        `gelaufene Strecke ${number} dm, optimale Entfernung ${number} dm, ` +
        `Zeitreserve ${number} s, verbleibende Abweichung ${number} dm, Ankunftsqualität ${number}`,
    ];
    expected.forEach((pattern, index) => {
      expect(lines[start + 1 + index]).toMatch(new RegExp(`^ {6}${pattern}$`));
    });
    expect(lines[start + 1 + expected.length]).toMatch(/^ 3 A:/);
  });

  it("puts every intermediate value in its place", () => {
    // All numbers differ, so that a mixed-up value changes the text.
    const typeValues = (base: number) => ({
      shotMixPercentage: base,
      personalShotDemand: base + 0.1,
      feasibility: (base + 0.2) / 100,
      suitability: base + 0.33,
      probability: (base + 0.4) / 100,
    });
    const intermediateValues: ShotIntermediateValues = {
      shotChoice: {
        power: typeValues(11),
        topspin: typeValues(12),
        slice: typeValues(13),
        dropShot: typeValues(14),
        lob: typeValues(15),
      },
      targetChoice: {
        lineMargin: 21.1,
        targetPoint: { x: 22, y: 23 },
        targetSide: "backhand",
        targetSideProbabilities: { forehand: 0.241, backhand: 0.759 },
      },
      execution: {
        net: {
          contributions: { skill: 31.1, safety: 32.2 },
          weightedSum: 33.3,
          surcharge: 0.344,
          result: 0.355,
        },
        scatter: {
          contributions: { arrivalQuality: 41.1, skill: 42.2 },
          weightedSum: 43.3,
          surcharge: 4.44,
          result: 45.5,
        },
        ballSpeed: {
          contributions: { risk: 51.1, skill: 52.2 },
          weightedSum: 53.3,
          result: 54.4,
        },
      },
      opponentArrival: {
        shotSide: "forehand",
        endPosition: { x: 61, y: 62 },
        reactionTime: 6.31,
        runningSpeed: 64.1,
        distanceCovered: 65.1,
        optimalDistance: 66.1,
        timeReserve: 6.71,
        remainingDeviation: 68.1,
        arrivalQuality: 69.1,
      },
    };
    const lines = linesOf([landed({ flightTime: 5.55, intermediateValues })]);
    expect(lines.slice(2, -1).map((line) => line.trim())).toEqual([
      "Schlagwahl Power: Schlagmix 11 %, persönlicher Anspruch 11,1, Machbarkeit 11,2 %, Eignung 11,33, Anteil 11,4 %",
      "Schlagwahl Topspin: Schlagmix 12 %, persönlicher Anspruch 12,1, Machbarkeit 12,2 %, Eignung 12,33, Anteil 12,4 %",
      "Schlagwahl Slice: Schlagmix 13 %, persönlicher Anspruch 13,1, Machbarkeit 13,2 %, Eignung 13,33, Anteil 13,4 %",
      "Schlagwahl Stop: Schlagmix 14 %, persönlicher Anspruch 14,1, Machbarkeit 14,2 %, Eignung 14,33, Anteil 14,4 %",
      "Schlagwahl Lob: Schlagmix 15 %, persönlicher Anspruch 15,1, Machbarkeit 15,2 %, Eignung 15,33, Anteil 15,4 %",
      "Zielwahl: Vorhandseite 24,1 %, Rückhandseite 75,9 %, gewählt Rückhandseite, Linienabstand 21,1 dm, Zielpunkt (22, 23)",
      "Ausführung Netz: Fähigkeit 31,1 + Sicherheit 32,2 = 33,3, Zuschlag +34,4 %, Ergebnis 35,5 %",
      "Ausführung Streuung: Ankunftsqualität 41,1 + Fähigkeit 42,2 = 43,3, Zuschlag ×4,44, Ergebnis 45,5 dm",
      "Ausführung Geschwindigkeit: Risiko 51,1 + Fähigkeit 52,2 = 53,3, Ergebnis 54,4 m/s, Flugzeit 5,55 s",
      "Ankunft B: Vorhand, Reaktionszeit 6,31 s, Laufgeschwindigkeit 64,1 m/s, gelaufene Strecke 65,1 dm, " +
        "optimale Entfernung 66,1 dm, Zeitreserve 6,71 s, verbleibende Abweichung 68,1 dm, Ankunftsqualität 69,1",
    ]);
  });

  it("shows no shot choice for a serve and no arrival for a fault", () => {
    const lines = playAndFormat(optionsFor("--zwischenwerte")).split("\n");
    const second = lines.findIndex((line) => line.startsWith(" 1 2. Aufschlag"));
    const ofFault = lines.slice(2, second).join("\n");
    expect(ofFault).toMatch(/Zielwahl/);
    expect(ofFault).not.toMatch(/Schlagwahl|Ankunft B/);
  });
});

describe("match log options", () => {
  it.each([0, 4294967295])("accepts the seed %d at the limit", (seed) => {
    expect(optionsFor("--seed", String(seed)).seed).toBe(seed);
  });

  it.each(["punkt", "game", "satz", "match"])(
    "gives the same text up to %s for the same seed and another one for another seed",
    (stop) => {
      const textOf = (seed: string): string =>
        playAndFormat(optionsFor("--seed", seed, "--bis", stop));
      const withoutHeader = (seed: string): string => textOf(seed).split("\n").slice(1).join("\n");
      expect(textOf("7")).toBe(textOf("7"));
      expect(withoutHeader("7")).not.toBe(withoutHeader("8"));
    },
  );

  it("uses two neutral right-handers, the coin toss and one game by default", () => {
    const { players, ...rest } = optionsFor();
    expect(rest).toEqual({
      seed: 1,
      firstServer: null,
      stop: "game",
      withShots: true,
      withCoordinates: false,
      withIntermediateValues: false,
    });
    const { innate } = PLAYER_TEMPLATES.neutral;
    const neutral = { ...PLAYER_TEMPLATES.neutral, innate: { ...innate, handedness: "right" } };
    expect(players).toEqual({ playerA: neutral, playerB: neutral });
  });

  it.each([
    ["neutral", PLAYER_TEMPLATES.neutral],
    ["konterspieler", PLAYER_TEMPLATES.counterpuncher],
    ["aufschlagriese", PLAYER_TEMPLATES.bigServer],
    ["kuenstler", PLAYER_TEMPLATES.artist],
  ])("uses the template %s", (name, template) => {
    const expected = { ...template, innate: { ...template.innate, handedness: "right" } };
    expect(optionsFor("--spieler-a", name).players.playerA).toEqual(expected);
    expect(optionsFor("--spieler-b", name).players.playerB).toEqual(expected);
  });

  it("sets template, hand and attributes per player", () => {
    const { players } = optionsFor(
      ...["--spieler-a", "aufschlagriese", "--attribut-a", "slice=80", "--attribut-a", "stop=7"],
      ...[
        "--spieler-b",
        "kuenstler",
        "--hand-b",
        "links",
        "--attribut-b",
        "rueckhandtyp=beidhaendig",
      ],
    );
    const { bigServer, artist } = PLAYER_TEMPLATES;
    expect(players.playerA).toEqual({
      ...bigServer,
      technical: { ...bigServer.technical, slice: 80, dropShot: 7 },
      innate: { ...bigServer.innate, handedness: "right" },
    });
    expect(players.playerB).toEqual({
      ...artist,
      innate: { ...artist.innate, handedness: "left", backhandType: "twoHanded" },
    });
  });

  it.each([
    ["vorhand", "technical", "forehand"],
    ["rueckhand", "technical", "backhand"],
    ["power", "technical", "power"],
    ["topspin", "technical", "topspin"],
    ["slice", "technical", "slice"],
    ["stop", "technical", "dropShot"],
    ["lob", "technical", "lob"],
    ["netzspiel", "technical", "netPlay"],
    ["power-aufschlag", "technical", "powerServe"],
    ["kick-aufschlag", "technical", "kickServe"],
    ["slice-aufschlag", "technical", "sliceServe"],
    ["ausdauer", "physical", "stamina"],
    ["schnelligkeit", "physical", "quickness"],
    ["regeneration", "physical", "regeneration"],
    ["koerpergroesse", "innate", "height"],
    ["spielintelligenz", "innate", "gameIntelligence"],
    ["mentale-staerke", "mental", "mentalStrength"],
    ["selbstvertrauen", "mental", "confidence"],
  ] as const)("changes only the attribute %s", (name, group, attribute) => {
    const base = optionsFor().players.playerA;
    const { playerA } = optionsFor("--attribut-a", `${name}=77`).players;
    expect(playerA).toEqual({ ...base, [group]: { ...base[group], [attribute]: 77 } });
  });

  it.each([
    [["--unbekannt", "1"], "Unbekannte Option „--unbekannt“."],
    [["--seed"], "Für „--seed“ fehlt der Wert."],
    [["--seed", "--koordinaten"], "Für „--seed“ fehlt der Wert."],
    [["--seed", "1", "--seed", "2"], "„--seed“ ist doppelt angegeben."],
    [["--seed", "1.5"], "Ein Seed muss eine ganze Zahl von 0 bis 4294967295 sein."],
    [["--seed", "-1"], "Ein Seed muss eine ganze Zahl von 0 bis 4294967295 sein."],
    [["--seed", "4294967296"], "Ein Seed muss eine ganze Zahl von 0 bis 4294967295 sein."],
    [["--seed", "1e3"], "Ein Seed muss eine ganze Zahl von 0 bis 4294967295 sein."],
    [["--seed", ""], "Ein Seed muss eine ganze Zahl von 0 bis 4294967295 sein."],
    [["--spieler-a", "x"], "Ungültiger Wert „x“ für „--spieler-a“."],
    [["--hand-b", "x"], "Ungültiger Wert „x“ für „--hand-b“."],
    [["--aufschlaeger", "C"], "Ungültiger Wert „C“ für „--aufschlaeger“. Möglich: A, B."],
    [["--bis", "ende"], "Ungültiger Wert „ende“ für „--bis“. Möglich: punkt, game, satz, match."],
    [
      ["--kurz", "--koordinaten"],
      "„--kurz“ zeigt keine Schläge und geht nicht zusammen mit „--koordinaten“.",
    ],
    [
      ["--zwischenwerte", "--kurz"],
      "„--kurz“ zeigt keine Schläge und geht nicht zusammen mit „--zwischenwerte“.",
    ],
    [["--seite", "vorteil"], "Unbekannte Option „--seite“."],
    [["--attribut-a", "slice"], "Ungültiges Attribut „slice“"],
    [["--attribut-a", "slice="], "Ungültiges Attribut „slice=“"],
    [["--attribut-b", "tempo=5"], "Unbekanntes Attribut „tempo“."],
    [["--attribut-b", "slice=viel"], "Ungültiger Wert „viel“ für das Attribut „slice“."],
    [["--attribut-b", "rueckhandtyp=3"], "Ungültiger Rückhandtyp „3“."],
  ])("rejects %j", (args, message) => {
    const result = parseArgs(args);
    expect(typeof result === "string" && result.startsWith(message)).toBe(true);
  });
});

describe("many points with the real balancing values", () => {
  it("roughly matches the estimate in docs/design/balancing.md", () => {
    const minimumPoints = 10_000;
    let points = 0;
    let shots = 0;
    let shortPoints = 0;
    for (let seed = 1; points < minimumPoints; seed += 1) {
      let state = newMatch(seed);
      for (let isOver = false; !isOver;) {
        const result = step(state, { kind: "playPoint" });
        const pointEvent = result.events.find((event) => event.kind === "point");
        const shotCount = pointEvent?.shotCount ?? NaN;
        points += 1;
        shots += shotCount;
        shortPoints += shotCount <= 4 ? 1 : 0;
        isOver = result.events.some((event) => event.kind === "match");
        state = result.state;
      }
    }
    expect(shots / points).toBeGreaterThan(4);
    expect(shots / points).toBeLessThan(4.6);
    expect(shortPoints / points).toBeGreaterThan(0.63);
    expect(shortPoints / points).toBeLessThan(0.71);
  });
});

describe("match log command", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  it("prints the log", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    main(["--seed", "3"]);
    expect(log).toHaveBeenCalledExactlyOnceWith(playAndFormat(optionsFor("--seed", "3")));
    expect(process.exitCode).toBeUndefined();
  });

  it("prints the usage for invalid options and the error of the engine for invalid players", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    main(["--bis", "x"]);
    expect(error).toHaveBeenLastCalledWith(expect.stringContaining("Aufruf: pnpm tool match-log"));
    const usage = String(error.mock.lastCall?.[0]);
    for (const text of [
      ...[
        "--seed",
        "--bis",
        "punkt, game, satz, match (Standard game)",
        "--spieler-a",
        "--spieler-b",
      ],
      ...["--hand-a", "--hand-b", "--attribut-a", "--attribut-b", "--aufschlaeger"],
      ...["--kurz", "--koordinaten", "--zwischenwerte"],
    ]) {
      expect(usage).toContain(text);
    }
    expect(process.exitCode).toBe(1);
    process.exitCode = undefined;
    main(["--attribut-a", "slice=101"]);
    expect(error).toHaveBeenLastCalledWith(
      "Fehler der Engine: Invalid player: technical.slice is 101, expected an integer from 1 to 100.",
    );
    expect(process.exitCode).toBe(1);
  });
});
