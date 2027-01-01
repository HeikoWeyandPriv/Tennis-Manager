import { describe, expect, it } from "vitest";
import { emptyMatchCounts } from "./count-matches.ts";
import type { MatchCounts } from "./count-matches.ts";
import { emptyRallyCounts } from "./count-rallies.ts";
import type { Share } from "./share.ts";
import { LEVELS, POINT_SHARES, RALLY, SERVE, WIN_RATES } from "../mass-test/benchmarks.ts";
import { formatRealData, isConfirmed, realDataGroups } from "./report.ts";
import type { RealDataFigure } from "./report.ts";
import { SOURCES } from "./sources.ts";

const FIGURE: RealDataFigure = {
  label: "Kennzahl",
  value: 74.4,
  target: 74,
  digits: 0,
  cases: 1467,
};
const report = (figure: RealDataFigure, commits = SOURCES.map(({ commit }) => commit)): string =>
  formatRealData(
    [{ title: "Gruppe", note: "Hinweis", caseLabel: "Matches", figures: [figure] }],
    commits,
  );

describe("isConfirmed", () => {
  it("compares after rounding like the target", () => {
    expect(isConfirmed(FIGURE)).toBe(true);
    expect(isConfirmed({ ...FIGURE, value: 74.6 })).toBe(false);
    expect(isConfirmed({ ...FIGURE, digits: 1 })).toBe(false);
    expect(isConfirmed({ ...FIGURE, value: null })).toBe(false);
    expect(isConfirmed({ ...FIGURE, target: undefined })).toBe(false);
  });
});

describe("formatRealData", () => {
  it("shows target, value, difference, verdict and the number of cases", () => {
    expect(report(FIGURE)).toContain("| Kennzahl | 74 | 74,4 | +0,4 | bestätigt | 1.467 |");
    expect(report(FIGURE)).toContain("**1 von 1 Sollwerten bestätigt.**");
  });

  it("shows no sign for a difference of zero", () => {
    expect(report({ ...FIGURE, value: 73.99 })).toContain("| 74 | 74,0 | ±0,0 | bestätigt |");
  });

  it("marks a difference", () => {
    const text = report({ ...FIGURE, value: 72.6 });
    expect(text).toContain("| Kennzahl | 74 | 72,6 | −1,4 | **weicht ab** | 1.467 |");
    expect(text).toContain("**0 von 1 Sollwerten bestätigt.**");
  });

  it("names sources and license, and warns about another state of the data", () => {
    expect(report(FIGURE)).not.toContain("Warnung");
    expect(report(FIGURE)).toContain("CC BY-NC-SA 4.0");
    for (const { url } of SOURCES) {
      expect(report(FIGURE)).toContain(url);
    }
    const changed = formatRealData([], ["abcdef0123", null]);
    expect(changed).toContain("**Warnung:** Datenstand abcdef0;");
    expect(changed).toContain("**Warnung:** Datenstand unbekannt;");
  });
});

/** Every share gets another value and another number of cases, so that no mix-up stays hidden. */
function filledCounts(): { matches: MatchCounts; rallies: ReturnType<typeof emptyRallyCounts> } {
  const matches = emptyMatchCounts();
  const rallies = emptyRallyCounts();
  let next = 0;
  const fill = (counts: object): void => {
    for (const [key, value] of Object.entries(counts) as [string, unknown][]) {
      next += 1;
      if (typeof value === "number") {
        Object.assign(counts, { [key]: next });
      } else if (typeof value === "object" && value !== null && "whole" in value) {
        Object.assign(value, { part: next, whole: 1000 + next });
      } else if (typeof value === "object" && value !== null) {
        fill(value);
      }
    }
  };
  for (const counts of [...matches.pairings.values(), ...matches.serve.values()]) {
    fill(counts);
  }
  fill(matches.levels);
  fill(rallies);
  return { matches, rallies };
}

describe("realDataGroups", () => {
  const { matches, rallies } = filledCounts();
  const groups = realDataGroups(matches, { matches: 12, rallies });
  const figuresOf = (title: string): readonly RealDataFigure[] =>
    groups.find((group) => group.title === title)!.figures;
  const percent = ({ part, whole }: Share): number => (100 * part) / whole;
  const average = ({ part, whole }: Share): number => part / whole;

  it("shows the win rate and the point share of a pairing", () => {
    const label = "301–500 gegen über 1000";
    const { winRate, pointShare, matches: cases } = matches.pairings.get("301-500.over1000")!;
    expect(figuresOf("Siegquoten nach Rang")).toContainEqual({
      label,
      value: percent(winRate),
      target: WIN_RATES.get("301-500.over1000"),
      digits: 0,
      cases: winRate.whole,
    });
    expect(figuresOf("Anteil gewonnener Punkte nach Rang")).toContainEqual({
      label,
      value: percent(pointShare),
      target: POINT_SHARES.get("301-500.over1000"),
      digits: 1,
      cases,
    });
  });

  it("shows the serve of a range", () => {
    const counts = matches.serve.get("over1000")!;
    const target = SERVE.over1000;
    const figure = (label: string, share: Share, soll: number): RealDataFigure => ({
      label: `über 1000: ${label}`,
      value: percent(share),
      target: soll,
      digits: 0,
      cases: counts.matches,
    });
    expect(figuresOf("Aufschlag nach Rang").slice(-4)).toEqual([
      figure("1. Aufschlag im Feld", counts.firstServesIn, target.firstServesIn),
      figure("2. Aufschlag im Feld", counts.secondServesIn, target.secondServesIn),
      figure("Punkte nach 1. Aufschlag", counts.firstServePointsWon, target.firstServePointsWon),
      figure("Punkte nach 2. Aufschlag", counts.secondServePointsWon, target.secondServePointsWon),
    ]);
  });

  it("shows the figures of a level", () => {
    const counts = matches.levels.challenger;
    const target = LEVELS.challenger;
    const figure = (label: string, share: Share, soll: number, digits: 0 | 1): RealDataFigure => ({
      label: `Challenger: ${label}`,
      value: percent(share),
      target: soll,
      digits,
      cases: counts.matches,
    });
    expect(figuresOf("Ebenen").slice(5, 10)).toEqual([
      figure("Punkte bei eigenem Aufschlag", counts.servePointsWon, target.servePointsWon, 1),
      figure("Gehaltene Aufschlagspiele", counts.serviceGamesHeld, target.serviceGamesHeld, 0),
      figure("Asse je Aufschlagpunkt", counts.aces, target.aces, 1),
      figure("Doppelfehler je Aufschlagpunkt", counts.doubleFaults, target.doubleFaults, 1),
      {
        label: "Challenger: Punkte je Match",
        value: average(counts.pointsPerMatch),
        target: target.pointsPerMatch,
        digits: 0,
        cases: counts.pointsPerMatch.whole,
      },
    ]);
  });

  it("shows the rallies", () => {
    const { returnDepth } = rallies;
    const figure = (label: string, share: Share, target: number): RealDataFigure => ({
      label,
      value: percent(share),
      target,
      digits: 0,
      cases: share.whole,
    });
    expect(figuresOf("Ballwechsel")).toEqual([
      {
        label: "Schläge im Schnitt",
        value: average(rallies.length),
        target: RALLY.length,
        digits: 1,
        cases: rallies.length.whole,
      },
      figure("Punkte nach höchstens 4 Schlägen", rallies.shortPoints, RALLY.shortPoints),
      figure("Winner einschließlich Asse", rallies.winnersWithAces, RALLY.winnersWithAces),
      figure("Erzwungene Fehler", rallies.forcedErrors, RALLY.forcedErrors),
      figure("Unerzwungene Fehler", rallies.unforcedErrors, RALLY.unforcedErrors),
      figure("Punkte mit Netzangriff", rallies.netAttackPoints, RALLY.netAttackPoints),
      figure("Stopps, die direkt Winner sind", rallies.dropShotWinners, RALLY.dropShotWinners),
      figure(
        "Returns im Feld: im Aufschlagfeld",
        returnDepth.serviceBox,
        RALLY.returnDepth.serviceBox,
      ),
      figure(
        "Returns im Feld: dahinter bis 91,5 dm vom Netz",
        returnDepth.middle,
        RALLY.returnDepth.middle,
      ),
      figure("Returns im Feld: bis zur Grundlinie", returnDepth.deep, RALLY.returnDepth.deep),
    ]);
    const note = groups.at(-1)?.note;
    expect(note).toContain("aus 12 Matches");
    expect(note).toContain(`${String(rallies.skipped)} Punkte ohne lesbaren Code`);
  });

  it("has every target of docs/design/balancing.md that comes from data", () => {
    const groups = realDataGroups(emptyMatchCounts(), { matches: 0, rallies: emptyRallyCounts() });
    expect(groups.map(({ title, figures }) => [title, figures.length])).toEqual([
      ["Siegquoten nach Rang", 16],
      ["Anteil gewonnener Punkte nach Rang", 16],
      ["Aufschlag nach Rang", 8 * 4],
      ["Ebenen", 3 * 5],
      ["Ballwechsel", 10],
    ]);
    const figures = groups.flatMap((group) => group.figures);
    expect(figures.filter(({ target }) => target === undefined)).toEqual([]);
    // Without any data there is no value instead of a division by zero.
    expect(figures.filter(({ value }) => value !== null)).toEqual([]);
  });
});
