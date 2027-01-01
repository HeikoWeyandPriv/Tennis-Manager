import { describe, expect, it } from "vitest";
import { emptyMatchCounts } from "./count-matches.ts";
import { emptyRallyCounts } from "./count-rallies.ts";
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

describe("realDataGroups", () => {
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
