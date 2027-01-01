import { describe, expect, it } from "vitest";
import { BALANCING } from "@tennis-manager/config";
import type { Measurements } from "./figures.ts";
import type { Run, SavedRun } from "./history.ts";
import { formatOverview, formatReport } from "./report.ts";

const measurementsOf = (values: Readonly<Record<string, number>>): Measurements =>
  Object.fromEntries(
    Object.entries(values).map(([id, value]) => [id, { value, standardError: 1 }]),
  );

const RUN: Run = {
  formatVersion: 1,
  kind: "trial",
  date: "2026-12-29T14:05:12.345Z",
  codeState: { commit: "abcdef0123456789", hasUncommittedChanges: true },
  seed: 7,
  matchesPerPairing: 1000,
  note: "Laufgeschwindigkeit erhöht",
  measurements: measurementsOf({
    "winRates.even.1-10.11-50": 76, // target 74: met
    "winRates.even.11-50.51-100": 70, // target 62: missed
    "winRates.even.51-100.101-200": 95, // target 59: warning, 2.4 times its limit
    "pointShares.even.1-10.11-50": 55.55, // target 52.8: missed, 0.9 times its limit
    "shotTypes.even.lob.winners": 5,
    "serve.varied.1-10.firstServesIn": 90, // target 63: warning, 3 times its limit
    "archetypes.bigServer.artist": 58, // 40 to 60: met
    "attributePoints.lob": 50.4,
    "attributeWins.lob": 51,
    "attributePoints.quickness": 57,
    "attributeWins.quickness": 90,
  }),
  brokenOff: [],
  balancing: BALANCING,
  players: {},
};

const BEFORE: SavedRun = {
  name: "2026-12-28-100000-uebernommen",
  run: {
    ...RUN,
    measurements: measurementsOf({
      "winRates.even.1-10.11-50": 78, // change −2.0, within 2 × √2
      "winRates.even.11-50.51-100": 80, // change −10.0; was a warning
      "winRates.even.51-100.101-200": 95,
      "attributePoints.quickness": 60,
      "attributeWins.quickness": 85,
      // Not part of the new run.
      "serve.even.1-10.firstServesIn": 90,
    }),
  },
};

const linesOf = (text: string): string[] => text.split("\n");

describe("formatReport", () => {
  const lines = linesOf(formatReport(RUN, BEFORE));

  it("starts with how the run was made", () => {
    expect(lines.slice(0, 8)).toEqual([
      "# Massentest",
      "",
      "- **Art:** Versuch",
      "- **Datum:** 29.12.2026, 14:05 Uhr (UTC)",
      "- **Code-Stand:** abcdef0, mit nicht festgeschriebenen Änderungen",
      "- **Seed:** 7, 1.000 Matches je Paarung",
      "- **Notiz:** Laufgeschwindigkeit erhöht",
      "- **Vergleich mit:** 2026-12-28-100000-uebernommen",
    ]);
  });

  it("counts the ratings per group, next to those before", () => {
    expect(lines).toContain(
      "| Siegquoten nach Rang, gleichmäßig | 1 (vorher 1) | 1 (vorher 0) | 1 (vorher 2) |",
    );
    // Not measured before.
    expect(lines).toContain("| Archetypen gegeneinander | 1 | 0 | 0 |");
    // The figure that this run lacks does not count.
    expect(lines).toContain("| **Gesamt** | 2 (vorher 1) | 2 (vorher 0) | 2 (vorher 2) |");
  });

  it("names the largest outliers first, measured by their tolerance", () => {
    const start = lines.indexOf("### Größte Ausreißer");
    expect(lines.slice(start + 2, start + 7)).toEqual([
      "- Aufschlag nach Rang, gemischt – 1–10: 1. Aufschlag im Feld: 90,0 statt 63,0",
      "- Siegquoten nach Rang, gleichmäßig – 51–100 gegen 101–200: 95,0 statt 59,0",
      // Not only warnings, so that the list does not vanish with them.
      "- Anteil gewonnener Punkte nach Rang, gleichmäßig – 1–10 gegen 11–50: 55,6 statt 52,8",
      "- Siegquoten nach Rang, gleichmäßig – 11–50 gegen 51–100: 70,0 statt 62,0",
      "",
    ]);
  });

  it("shows target, result, rating, comparison and change of every figure", () => {
    expect(lines).toContain("| Kennzahl | Soll | Ergebnis | Bewertung | Vergleich | Änderung |");
    expect(lines).toContain(
      "| 1–10 gegen 11–50 | 74,0 | 76,0 | getroffen | 78,0 | −2,0 (Zufall) |",
    );
    expect(lines).toContain("| 11–50 gegen 51–100 | 62,0 | 70,0 | daneben | 80,0 | −10,0 |");
    expect(lines).toContain(
      "| 51–100 gegen 101–200 | 59,0 | 95,0 | **Warnung** | 95,0 | ±0,0 (Zufall) |",
    );
    // Without a comparison, and without target and comparison.
    expect(lines).toContain("| 1–10 gegen 11–50 | 52,8 | 55,6 | daneben | – | – |");
    expect(lines).toContain("| Lob: Winner | – | 5,0 | – | – | – |");
  });

  it("sorts the attributes by their effect", () => {
    const start = lines.findIndex((line) => line.startsWith("| Schnelligkeit"));
    expect(lines.slice(start, start + 2)).toEqual([
      "| Schnelligkeit | 57,0 | −3,0 | 90,0 | +5,0 |",
      "| Lob | 50,4 | – | 51,0 | – |",
    ]);
  });

  it("explains the marks", () => {
    expect(lines.find((line) => line.startsWith("**Bewertung:**"))).toContain(
      "im Rahmen des Zufalls",
    );
  });

  it("works without a comparison, note and git", () => {
    const text = formatReport({ ...RUN, kind: null, note: null, codeState: null }, null);
    expect(text).toContain("- **Art:** nicht gespeichert");
    expect(text).toContain("- **Code-Stand:** unbekannt");
    expect(text).toContain("- **Notiz:** keine");
    expect(text).toContain("noch kein übernommener Lauf");
    expect(text).toContain("| **Gesamt** | 2 | 2 | 2 |");
    expect(text).not.toContain("vorher");
  });

  it("a section without targets needs no overview table", () => {
    const measurements = measurementsOf({ "attributePoints.lob": 50, "attributeWins.lob": 50 });
    const text = formatReport({ ...RUN, measurements }, null);
    expect(text).toContain("Keine Kennzahl mit Sollwert in diesem Lauf.");
    expect(text).not.toContain("## Durchgang");
  });
});

describe("matches broken off", () => {
  const breakOff = (count: number): Run => ({
    ...RUN,
    brokenOff: Array.from({ length: count }, (_, index) => ({
      pairing: "archetypes.bigServer.artist",
      seed: index + 1,
      message: "too long",
    })),
  });

  it("names number, pairing, seed and message", () => {
    expect(formatOverview(RUN, null)).toContain("**Abgebrochene Matches:** keine");
    const text = formatOverview(breakOff(2), null);
    expect(text).toContain("**Abgebrochene Matches:** 2.");
    expect(text).toContain("- archetypes.bigServer.artist, Seed 2: too long");
  });

  it("lists the first 10 only", () => {
    const text = formatOverview(breakOff(12), null);
    expect(text).toContain("Seed 10:");
    expect(text).not.toContain("Seed 11:");
    expect(text).toContain("- und 2 weitere");
  });
});
