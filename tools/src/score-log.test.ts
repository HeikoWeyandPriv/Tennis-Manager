import { describe, expect, it } from "vitest";
import { STANDARD_SCORING_FORMAT, step } from "@tennis-manager/engine";
import type { MatchConfig, PlayerId } from "@tennis-manager/engine";
import { playMatch } from "./match-play.ts";
import { createPointSource } from "./point-source.ts";
import { formatMatch, formatRandomMatch, formatScenario } from "./score-log.ts";
import { SCENARIOS } from "./scenarios.ts";

const SERVER_RATE = 0.65;

function randomMatch(matchSeed: number, pointSourceSeed: number, rate: number) {
  const source = createPointSource(pointSourceSeed, rate);
  const config: MatchConfig = { scoringFormat: STANDARD_SCORING_FORMAT, seed: matchSeed };
  return playMatch(config, (state) => source.next(state.server));
}

describe("determinism proof", () => {
  it("gives identical events and final states for the same seeds and rate", () => {
    const first = randomMatch(11, 22, SERVER_RATE);
    const second = randomMatch(11, 22, SERVER_RATE);
    expect(first.points.length).toBeGreaterThan(40);
    expect(second.points.map((point) => point.result.events)).toEqual(
      first.points.map((point) => point.result.events),
    );
    expect(second.finalState).toEqual(first.finalState);
    expect(second.initialState).toEqual(first.initialState);
  });

  it("gives another course for another seed", () => {
    const base = randomMatch(11, 22, SERVER_RATE);
    const otherPointSource = randomMatch(11, 23, SERVER_RATE);
    // The point source only knows the server, so a match seed must change the coin toss
    // to change the course; look for the first seed that does.
    const otherSeed = Array.from({ length: 50 }, (_unused, index) => 12 + index).find(
      (seed) => randomMatch(seed, 22, SERVER_RATE).initialState.server !== base.initialState.server,
    );
    expect(otherSeed).toBeDefined();
    const otherMatch = randomMatch(otherSeed ?? 12, 22, SERVER_RATE);
    const events = (match: typeof base): unknown => match.points.map((p) => p.result.events);
    expect(events(otherPointSource)).not.toEqual(events(base));
    expect(events(otherMatch)).not.toEqual(events(base));
  });

  it("gives the same text for the same seeds", () => {
    expect(formatRandomMatch(5, 6, SERVER_RATE)).toBe(formatRandomMatch(5, 6, SERVER_RATE));
  });
});

describe("random example match", () => {
  it("is a complete standard match that ends with the match end", () => {
    const played = randomMatch(1, 1, SERVER_RATE);
    const last = played.points.at(-1)?.result.events.map((event) => event.kind);
    expect(last).toContain("match");
    const { sets } = played.finalState.score;
    expect(Math.max(sets.playerA, sets.playerB)).toBe(STANDARD_SCORING_FORMAT.setsToWin);
  });

  it("is rejected by the engine when more input follows", () => {
    const played = randomMatch(1, 1, SERVER_RATE);
    const winner: PlayerId = "playerA";
    expect(() => step(played.finalState, { kind: "pointResult", winningPlayer: winner })).toThrow(
      /match is over/,
    );
  });

  it("stops a point source that never ends a match", () => {
    expect(() => randomMatch(1, 1, 1)).toThrow(/did not end/);
  });
});

describe("score log text", () => {
  const text = formatRandomMatch(1, 1, SERVER_RATE);

  it("shows a line per point: point, server, importance, winner, score in the game", () => {
    expect(text).toMatch(
      /^Punkt {3}1 \| Aufschläger [AB] \| Wichtigkeit 0 \(normaler Punkt\) \| Punkt für [AB] \| (15:0|0:15)$/m,
    );
  });

  it("shows games and sets only in the marker lines, when they change", () => {
    const lines = text.split("\n");
    for (const line of lines.filter((candidate) => candidate.startsWith("Punkt "))) {
      expect(line).not.toMatch(/Games|Sätze/);
    }
    for (const line of lines.filter((candidate) => candidate.includes("Sätze"))) {
      expect(line).toMatch(/^ {4}(=== SATZ|\*\*\* MATCHENDE)/);
    }
  });

  it("writes a set won by the second player as 6:7 with the loser's tiebreak points", () => {
    expect(text).toMatch(/=== SATZ für B: 6:7 \(4\), Sätze 0:2 ===/);
    expect(text).toMatch(/\*\*\* MATCHENDE: B gewinnt 0:2 \(5:7, 6:7 \(4\)\) \*\*\*/);
    expect(text).toMatch(/^Endstand nach 154 Punkten: 5:7, 6:7 \(4\)$/m);
  });

  it("marks game, set and match end", () => {
    expect(text).toMatch(/>>> GAME für [AB]/);
    expect(text).toMatch(/=== SATZ für [AB]: /);
    expect(text).toMatch(/\*\*\* MATCHENDE: [AB] gewinnt /);
    expect(text).toMatch(/--- CHANGEOVER/);
  });

  it("names the seeds and the rate in the header", () => {
    expect(text).toContain("Match-Seed 1, Seed der Punktquelle 1, Aufschlägerquote 65 %");
  });
});

describe("scenario output", () => {
  const output = (name: string): string => {
    const scenario = SCENARIOS.find((candidate) => candidate.name === name);
    if (scenario === undefined) {
      throw new Error(`Unknown scenario ${name}.`);
    }
    return formatScenario(scenario);
  };

  it("shows deuce, advantage and break point in the game and set scenario", () => {
    const text = output("game-und-satz");
    expect(text).toMatch(/Wichtigkeit 3 \(Breakball\) \| Punkt für B \| Einstand$/m);
    expect(text).toMatch(/\| Punkt für A \| Vorteil A$/m);
    expect(text).toMatch(/=== SATZ für A: 7:5, Sätze 1:0 ===/);
    expect(text).toMatch(/--- SATZPAUSE ---/);
  });

  it("shows game points as 0, 15, 30 and 40", () => {
    const text = output("game-und-satz");
    expect(text).toMatch(/^Punkt {3}1 .* \| 15:0$/m);
    expect(text).toMatch(/^Punkt {3}2 .* \| 30:0$/m);
    expect(text).toMatch(/^Punkt {3}3 .* \| 40:0$/m);
  });

  it("shows Game at the end of a game, followed by the games in the marker line", () => {
    expect(output("game-und-satz")).toMatch(
      /^Punkt {2}16 \| Aufschläger B \| Wichtigkeit 3 \(Breakball\) \| Punkt für A \| Game\n {4}>>> GAME für A: Games 2:0$/m,
    );
  });

  it("shows the tiebreak with its changeovers", () => {
    const text = output("tiebreak");
    expect(text).toMatch(/ein Tiebreak beginnt/);
    expect(text).toMatch(/\| Tiebreak 7:7$/m);
    expect(text).toMatch(/^Punkt {2}68 .* \| Punkt für A \| Tiebreak 11:9$/m);
    expect(text).toMatch(/=== SATZ für A: 7:6 \(9\), Sätze 1:0 ===/);
  });

  it("names the importance in the tiebreak without game point and break point", () => {
    const text = output("tiebreak");
    expect(text).toMatch(/Wichtigkeit 2 \(Tiebreak-Punkt\) \| Punkt für A \| Tiebreak 1:0$/m);
    expect(text).toMatch(/Wichtigkeit 3 \(Tiebreak-Gleichstand\) .* \| Tiebreak 7:6$/m);
    // The point of the game to 6:6 ends with "Game"; only tiebreak points show "Tiebreak".
    const tiebreakLines = text.split("\n").filter((line) => line.includes("| Tiebreak "));
    expect(tiebreakLines.length).toBeGreaterThan(0);
    for (const line of tiebreakLines) {
      expect(line).not.toMatch(/Spielball|Breakball/);
    }
  });

  it("shows the server of the next set after the tiebreak", () => {
    expect(output("tiebreak")).toMatch(
      /^Endstand nach 68 Punkten: 7:6 \(9\) – Match läuft noch, nächster Aufschläger B$/m,
    );
  });

  it("has no set break after the last set", () => {
    const text = output("changeover-rhythmus");
    expect(text.match(/--- SATZPAUSE ---/g)).toHaveLength(2);
    expect(text).toMatch(/\*\*\* MATCHENDE: A gewinnt 2:1 \(6:1, 1:6, 6:1\) \*\*\*\n\nEndstand/);
  });

  it("shows the rejected input after the match end", () => {
    const text = output("matchende");
    expect(text).toMatch(/Wichtigkeit 5 \(Matchball\)/);
    expect(text).toMatch(
      /Eingabe nach dem Matchende abgelehnt \(Fehler der Engine\): .*match is over/,
    );
  });

  it("states a wrongly accepted input as an error", () => {
    const played = randomMatch(1, 1, SERVER_RATE);
    expect(formatMatch(played, [], null)).toContain("FEHLER");
  });
});
