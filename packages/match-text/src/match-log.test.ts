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
import { describe, expect, it } from "vitest";
import {
  formatPoint,
  markerLines,
  matchLogHeader,
  pointLines,
  type LoggedPoint,
  type MatchLogDetail,
} from "./match-log";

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
    opponentArrival: { optimalHitPoint: { x: -25, y: 125 }, volleyPoint: null, arrivalBand },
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

const pair = (playerA: number, playerB: number) => ({ playerA, playerB });

/** The score at the match start with changes. */
function scoreWith(changes: Partial<MatchScore> = {}): MatchScore {
  const zero = pair(0, 0);
  return { points: zero, games: zero, sets: zero, tiebreak: null, setResults: [], ...changes };
}

const A_BELOW = { playerA: "lower", playerB: "upper" } as const;
const A_ABOVE = { playerA: "upper", playerB: "lower" } as const;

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

/** A point with the given content; everything left out is a plain first point. */
function loggedPoint(given: GivenPoint): LoggedPoint {
  const { shotEvents = [landed()], shotCount = shotEvents.length, laterEvents = [] } = given;
  const { pointEnding = "winner", importance = 0, winningPlayer = "playerA" } = given;
  const before = {
    server: given.server ?? "playerA",
    score: scoreWith(given.scoreBefore),
    courtHalves: A_BELOW,
  };
  const score = scoreWith(given.scoreAfter ?? { points: pair(1, 0) });
  const events: MatchEvent[] = [
    ...shotEvents,
    { kind: "point", winningPlayer, score, importance, pointEnding, shotCount },
    ...laterEvents,
  ];
  return { number: 7, before, state: { score, courtHalves: A_BELOW }, events };
}

/** The lines that the tool prints for the point. */
function linesOfPoint(given: GivenPoint): string[] {
  return formatPoint(loggedPoint(given), {
    withShots: given.withShots ?? true,
    withCoordinates: given.withCoordinates ?? false,
  }).split("\n");
}

const linesOf = (shotEvents: readonly ShotEvent[]): string[] => linesOfPoint({ shotEvents });

describe("match log: first line", () => {
  it("names the seed and the first server", () => {
    expect(matchLogHeader(279, "playerB")).toBe("Match-Seed 279 | Erster Aufschläger: B");
  });
});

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
    const volleyed = landed({ result: "lineBall", hasBounced: false });
    expect(linesOf([volleyed])[1]).not.toContain("Linienball");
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

  it("names a volley and the place where the ball before it is taken out of the air", () => {
    const lines = linesOfPoint({
      shotEvents: [
        landed({
          hasBounced: false,
          opponentArrival: {
            optimalHitPoint: { x: -25, y: 125 },
            volleyPoint: { x: -14, y: 70 },
            arrivalBand: "comfortable",
          },
        }),
        missed("net", {
          hittingPlayer: "playerB",
          shot: { kind: "rally", shotType: "volley", shotSide: "backhand" },
        }),
      ],
      withCoordinates: true,
    });
    expect(lines[2]).toMatch(
      /^ +Kontaktpunkt \(1, -120\), Volleypunkt \(-14, 70\), Aufsetzpunkt \(-20, 100\), /,
    );
    expect(lines[3]).toBe(" 2 B: Rückhand Volley, 90 km/h, Netz – Fehler");
  });

  it.each([
    ["forehand", "Vorhand"],
    ["backhand", "Rückhand"],
  ] as const)("names a smash with its side: %s", (shotSide, label) => {
    const smash = landed({ shot: { kind: "rally", shotType: "smash", shotSide } });
    expect(linesOf([smash])[1]).toContain(` A: ${label} Schmetterball, `);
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

describe("match log: one line per point", () => {
  it("shows header and ending in one line, without the shots", () => {
    expect(linesOfPoint({ withShots: false, winningPlayer: "playerB" })).toEqual([
      "Punkt 7 | 0:0 | Aufschlag A, Einstandseite | Wichtigkeit 0 (normaler Punkt) | " +
        "Punkt für B: Winner nach 1 Schlag | 15:0",
    ]);
  });
});

describe("match log: lines next to the match", () => {
  const SHOTS = [
    missed("outClose", { shot: FIRST_SERVE }),
    landed({ shot: SECOND_SERVE, namedArea: "middleLeft" }, "comfortable"),
    landed({
      hittingPlayer: "playerB",
      shot: { kind: "rally", shotType: "dropShot", shotSide: "backhand" },
      namedArea: "shortCenter",
    }),
    missed("net"),
  ];
  const POINT = loggedPoint({
    shotEvents: SHOTS,
    shotCount: 3,
    pointEnding: "forcedError",
    winningPlayer: "playerB",
    importance: 3,
    scoreBefore: { points: pair(2, 3) },
    scoreAfter: { points: pair(3, 3) },
  });
  const shown = (detail: MatchLogDetail, hitShots: number, arrivedShots: number): string[] =>
    pointLines(POINT, detail, { hitShots, arrivedShots });

  it("shows the finished point in full like the tool", () => {
    const text = formatPoint(POINT, { withShots: true, withCoordinates: false });
    expect(pointLines(POINT, "full", null)).toEqual(text.split("\n"));
  });

  it("shows only the course in the short form", () => {
    expect(pointLines(POINT, "short", null)).toEqual([
      "Punkt 7 | 30:40 | Aufschlag A",
      "   1. Aufschlag A: Power, Aus knapp",
      " 1 2. Aufschlag A: Kick, B erreicht bequem",
      " 2 B: Stop, A erreicht knapp",
      " 3 A: Topspin, Netz",
      "Punkt für B: Erzwungener Fehler | Einstand",
    ]);
  });

  it.each([
    ["comfortable", "bequem"],
    ["underPressure", "unter Druck"],
    ["barely", "knapp"],
    ["missed", "nicht"],
  ] as const)("names the arrival %s in both forms", (band, text) => {
    const point = loggedPoint({ shotEvents: [landed({}, band)] });
    expect(pointLines(point, "short", null)[1]).toBe(` 1 A: Topspin, B erreicht ${text}`);
    expect(pointLines(point, "full", null)[1]).toMatch(new RegExp(` \\| B erreicht ihn ${text}$`));
  });

  it("starts with the first line alone", () => {
    expect(shown("short", 0, 0)).toEqual(["Punkt 7 | 30:40 | Aufschlag A"]);
    expect(shown("full", 0, 0)).toEqual([
      "Punkt 7 | 30:40 | Aufschlag A, Vorteilseite | Wichtigkeit 3 (Breakball)",
    ]);
  });

  it("tells target, fault and arrival only when the ball has arrived", () => {
    expect(shown("full", 3, 2).at(-1)).toBe(" 2 B: Rückhand Stop, 90 km/h");
    expect(shown("full", 3, 3).at(-1)).toMatch(
      /^ 2 B: Rückhand Stop, 90 km\/h, kurz Mitte +\| A erreicht ihn knapp$/,
    );
    expect(shown("short", 4, 3).at(-1)).toBe(" 3 A: Topspin");
    expect(shown("full", 4, 3).at(-1)).toBe(" 3 A: Vorhand Topspin, 90 km/h");
    // Without the last line of the point, which belongs to the final picture.
    expect(shown("full", 4, 4).at(-1)).toBe(" 3 A: Vorhand Topspin, 90 km/h, Netz – Fehler");
  });

  it("does not tell by a missing number that a flying serve is a fault", () => {
    const numberOf = (line = ""): string => line.slice(0, 3);
    for (const detail of ["short", "full"] as const) {
      expect(numberOf(shown(detail, 1, 0)[1])).toBe("   ");
      expect(numberOf(shown(detail, 1, 1)[1])).toBe("   ");
      expect(numberOf(shown(detail, 2, 1)[2])).toBe("   ");
      expect(numberOf(shown(detail, 2, 2)[2])).toBe(" 1 ");
    }
  });

  it("does not tell by empty room that a longer line follows", () => {
    const point = loggedPoint({
      shotEvents: [
        landed({ shot: FIRST_SERVE, namedArea: "deepLeft" }),
        landed({ namedArea: "middleCenter", result: "lineBall" }),
      ],
    });
    const serve = " 1 1. Aufschlag A: Power, 90 km/h, tief links";
    const whole = pointLines(point, "full", null)[1];
    expect(whole).toMatch(/links {2,}\| B/);
    expect(pointLines(point, "full", { hitShots: 2, arrivedShots: 1 })[1]).toBe(
      `${serve} | B erreicht ihn knapp`,
    );
    expect(pointLines(point, "full", { hitShots: 2, arrivedShots: 2 })[1]).toBe(whole);
  });
});

describe("match log: marker lines", () => {
  const winningPlayer = "playerA";
  const game = (score: MatchScore): MatchEvent => ({ kind: "game", winningPlayer, score });

  /** Marker lines of a point with the given events and court halves before and after it. */
  function markersOf(
    events: readonly MatchEvent[],
    isLastPoint: boolean,
    [halvesBefore, halvesAfter]: readonly [MatchState["courtHalves"], MatchState["courtHalves"]] = [
      A_BELOW,
      A_BELOW,
    ],
  ): string[] {
    const score = scoreWith();
    const before = { score, server: "playerA", courtHalves: halvesBefore } as const;
    const state = { score, courtHalves: halvesAfter };
    return markerLines({ number: 7, before, state, events }, isLastPoint);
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

describe("match log: intermediate values", () => {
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
});
