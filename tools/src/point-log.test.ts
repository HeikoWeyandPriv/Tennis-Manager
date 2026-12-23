import { afterEach, describe, expect, it, vi } from "vitest";
import { BALANCING, PLAYER_TEMPLATES } from "@tennis-manager/config";
import type {
  ArrivalBand,
  HitShot,
  NamedArea,
  PointEnding,
  ShotEvent,
  ShotIntermediateValues,
  SimulatedPoint,
} from "@tennis-manager/engine";
import { createRngStreams, simulatePoint } from "@tennis-manager/engine";
import { formatPoint, main, parseArgs, playAndFormat } from "./point-log.ts";
import type { PointLogOptions } from "./point-log.ts";

const FIRST_SERVE: HitShot = { kind: "serve", serveType: "power", serveNumber: 1 };
const SECOND_SERVE: HitShot = { kind: "serve", serveType: "kick", serveNumber: 2 };
const RALLY_SHOT: HitShot = { kind: "rally", shotType: "topspin", shotSide: "forehand" };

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
    opponentEndPosition: { x: -14, y: 125 },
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
    opponentEndPosition: { x: 0, y: 119 },
    ...changes,
  });
}

function linesOf(
  shotEvents: readonly ShotEvent[],
  pointEnding: PointEnding = "winner",
  withCoordinates = false,
): string[] {
  const point: SimulatedPoint = {
    winningPlayer: "playerA",
    pointEnding,
    shotEvents,
    rngStreams: createRngStreams(1),
  };
  return formatPoint(point, "Kopf", { withCoordinates }).split("\n");
}

function optionsFor(...args: string[]): PointLogOptions {
  const options = parseArgs(args);
  if (typeof options === "string") {
    throw new Error(options);
  }
  return options;
}

describe("point log text", () => {
  it("prints the agreed example (issue #149)", () => {
    // Changes with the balancing values; then check the new text and replace it.
    expect(playAndFormat(optionsFor())).toBe(
      [
        "Aufschlag A, Einstandseite | Seed 1",
        "",
        "   1. Aufschlag A: Power, 180 km/h, Netz – Fehler",
        " 1 2. Aufschlag A: Slice, 145 km/h, mittel links | B erreicht ihn knapp",
        " 2 B: Vorhand Lob, 50 km/h, tief Mitte           | A erreicht ihn bequem",
        " 3 A: Vorhand Topspin, 94 km/h, tief links       | B erreicht ihn knapp",
        " 4 B: Vorhand Slice, 76 km/h, tief Mitte         | A erreicht ihn bequem",
        " 5 A: Vorhand Topspin, 94 km/h, tief rechts      | B erreicht ihn nicht",
        "",
        "Punkt für A: Winner nach 5 Schlägen",
      ].join("\n"),
    );
  });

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
      expect(linesOf([landed({ namedArea })])[2]).toBe(
        ` 1 A: Vorhand Topspin, 90 km/h, ${text} | B erreicht ihn knapp`,
      );
    },
  );

  it("marks a line ball", () => {
    expect(linesOf([landed({ result: "lineBall" })])[2]).toContain("tief links (Linienball) |");
  });

  it.each([
    ["net", "Netz"],
    ["outClose", "Aus knapp"],
    ["outFar", "Aus weit"],
  ] as const)("names the error %s", (result, text) => {
    expect(linesOf([missed(result)])[2]).toBe(` 1 A: Vorhand Topspin, 90 km/h, ${text} – Fehler`);
  });

  it.each([
    ["comfortable", "bequem"],
    ["underPressure", "unter Druck"],
    ["barely", "knapp"],
    ["missed", "nicht"],
  ] as const)("describes the arrival %s", (band, text) => {
    expect(linesOf([landed({}, band)])[2]).toMatch(new RegExp(`\\| B erreicht ihn ${text}$`));
    expect(linesOf([landed({ hittingPlayer: "playerB" }, band)])[2]).toMatch(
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
      expect(linesOf([landed({ shot })])[2]).toContain(` 1 ${text}, 90 km/h`);
    },
  );

  it.each([
    ["winner", "Winner nach 2 Schlägen"],
    ["forcedError", "Erzwungener Fehler nach 2 Schlägen"],
    ["unforcedError", "Unerzwungener Fehler nach 2 Schlägen"],
  ] as const)("names the ending %s", (ending, text) => {
    const lines = linesOf([landed({ shot: FIRST_SERVE }), landed()], ending);
    expect(lines.at(-1)).toBe(`Punkt für A: ${text}`);
  });

  it("names an ace", () => {
    expect(linesOf([landed({ shot: FIRST_SERVE }, "missed")], "ace").at(-1)).toBe(
      "Punkt für A: Ass nach 1 Schlag",
    );
  });

  it("does not count faulty serves and names a double fault", () => {
    const fault = missed("net", { shot: FIRST_SERVE });
    expect(linesOf([fault, missed("outFar", { shot: SECOND_SERVE })], "doubleFault")).toEqual([
      "Kopf",
      "",
      "   1. Aufschlag A: Power, 90 km/h, Netz – Fehler",
      "   2. Aufschlag A: Kick, 90 km/h, Aus weit – Fehler",
      "",
      "Punkt für A: Doppelfehler",
    ]);
    expect(linesOf([fault, landed({ shot: SECOND_SERVE }), landed()]).at(-1)).toBe(
      "Punkt für A: Winner nach 2 Schlägen",
    );
  });

  it("shows the coordinates that belong to the result", () => {
    const lines = linesOf([landed(), missed("outClose"), missed("net")], "forcedError", true);
    expect(lines.filter((line) => line.startsWith("      "))).toEqual([
      "      Kontaktpunkt (1, -120), Aufsetzpunkt (-20, 100), optimaler Schlagort (-25, 125), Endposition B (-14, 125)",
      "      Kontaktpunkt (1, -120), Aufsetzpunkt (-20, 121), Endposition B (0, 119)",
      "      Kontaktpunkt (1, -120), Netzstelle (-3, 0), Endposition B (0, 119)",
    ]);
  });
});

describe("point log with details", () => {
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
    expect(lines.slice(3, -2).map((line) => line.trim())).toEqual([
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
    const ofFault = lines.slice(3, second).join("\n");
    expect(ofFault).toMatch(/Zielwahl/);
    expect(ofFault).not.toMatch(/Schlagwahl|Ankunft B/);
  });
});

describe("point log options", () => {
  it("gives the same text for the same seed and another one for another seed", () => {
    expect(playAndFormat(optionsFor("--seed", "7"))).toBe(playAndFormat(optionsFor("--seed", "7")));
    const withoutHeader = (seed: string): string =>
      playAndFormat(optionsFor("--seed", seed)).split("\n").slice(1).join("\n");
    expect(withoutHeader("7")).not.toBe(withoutHeader("8"));
  });

  it("uses two neutral right-handers and the serve of A from the deuce side by default", () => {
    const { players, ...rest } = optionsFor();
    expect(rest).toEqual({
      seed: 1,
      server: "playerA",
      serviceSide: "deuce",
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
    ["A", "einstand", "Aufschlag A, Einstandseite", / 1\. Aufschlag A: /],
    ["A", "vorteil", "Aufschlag A, Vorteilseite", / 1\. Aufschlag A: /],
    ["B", "einstand", "Aufschlag B, Einstandseite", / 1\. Aufschlag B: /],
    ["B", "vorteil", "Aufschlag B, Vorteilseite", / 1\. Aufschlag B: /],
  ])("plays the serve of %s from the side %s", (server, side, header, serve) => {
    const options = optionsFor("--aufschlaeger", server, "--seite", side, "--koordinaten");
    const lines = playAndFormat(options).split("\n");
    expect(lines[0]).toBe(`${header} | Seed 1`);
    expect(lines[2]).toMatch(serve);
    expect(lines[3]).toContain(`Kontaktpunkt (${side === "einstand" ? "5" : "-5"}, -119)`);
  });

  it.each([
    [["--unbekannt", "1"], "Unbekannte Option „--unbekannt“."],
    [["--seed"], "Für „--seed“ fehlt der Wert."],
    [["--seed", "--koordinaten"], "Für „--seed“ fehlt der Wert."],
    [["--seed", "1", "--seed", "2"], "„--seed“ ist doppelt angegeben."],
    [["--seed", "1.5"], "Ein Seed muss eine ganze Zahl von 0 bis 4294967295 sein."],
    [["--seed", ""], "Ein Seed muss eine ganze Zahl von 0 bis 4294967295 sein."],
    [["--spieler-a", "x"], "Ungültiger Wert „x“ für „--spieler-a“."],
    [["--hand-b", "x"], "Ungültiger Wert „x“ für „--hand-b“."],
    [["--aufschlaeger", "C"], "Ungültiger Wert „C“ für „--aufschlaeger“. Möglich: A, B."],
    [["--seite", "x"], "Ungültiger Wert „x“ für „--seite“. Möglich: einstand, vorteil."],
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
    const { playerA, playerB } = optionsFor().players;
    const points = 10_000;
    let shots = 0;
    let shortPoints = 0;
    let rngStreams = createRngStreams(2026);
    for (let index = 0; index < points; index += 1) {
      const point = simulatePoint(
        {
          players: { playerA, playerB },
          server: "playerA",
          serverHalf: "lower",
          serviceSide: index % 2 === 0 ? "deuce" : "advantage",
          rngStreams,
        },
        BALANCING,
      );
      rngStreams = point.rngStreams;
      // Faulty serves do not count, so a double fault has no shots (issue #149).
      const count = point.shotEvents.filter(
        ({ shot, opponentArrival }) => shot.kind === "rally" || opponentArrival !== null,
      ).length;
      shots += count;
      shortPoints += count <= 4 ? 1 : 0;
    }
    expect(shots / points).toBeGreaterThan(4);
    expect(shots / points).toBeLessThan(4.6);
    expect(shortPoints / points).toBeGreaterThan(0.63);
    expect(shortPoints / points).toBeLessThan(0.71);
  });
});

describe("point log command", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  it("prints the point", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    main(["--seed", "3"]);
    expect(log).toHaveBeenCalledExactlyOnceWith(playAndFormat(optionsFor("--seed", "3")));
    expect(process.exitCode).toBeUndefined();
  });

  it("prints the usage for invalid options and the error of the engine for invalid players", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    main(["--seite", "x"]);
    expect(error).toHaveBeenLastCalledWith(expect.stringContaining("Aufruf: pnpm tool point-log"));
    expect(process.exitCode).toBe(1);
    process.exitCode = undefined;
    main(["--attribut-a", "slice=101"]);
    expect(error).toHaveBeenLastCalledWith(
      "Fehler der Engine: Invalid player: technical.slice is 101, expected an integer from 1 to 100.",
    );
    expect(process.exitCode).toBe(1);
  });
});
