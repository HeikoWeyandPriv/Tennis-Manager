import { afterEach, describe, expect, it, vi } from "vitest";
import { BALANCING, createPlayer, PLAYER_TEMPLATES } from "@tennis-manager/config";
import type { MatchEvent, MatchState, PlayerId } from "@tennis-manager/engine";
import { STANDARD_SCORING_FORMAT, startMatch, step } from "@tennis-manager/engine";
import { main, parseArgs, playAndFormat } from "./match-log.ts";
import type { MatchLogOptions } from "./match-log.ts";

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

function optionsFor(...args: string[]): MatchLogOptions {
  const options = parseArgs(args);
  if (typeof options === "string") {
    throw new Error(options);
  }
  return options;
}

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
