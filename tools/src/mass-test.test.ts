import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BALANCING, EFFECTIVE_ATTRIBUTES } from "@tennis-manager/config";
import { main, parseArgs, runMassTest } from "./mass-test.ts";
import type { MassTestOptions, Surroundings } from "./mass-test.ts";
import { measureAll } from "./mass-test/figures.ts";
import { loadRun, saveRun } from "./mass-test/history.ts";
import type { Run } from "./mass-test/history.ts";
import { PAIRINGS } from "./mass-test/pairings.ts";
import { fromRawCounts } from "./mass-test/raw-counts.ts";

// One of every section is enough here and much faster than all of them.
const SOME_PAIRINGS = PAIRINGS.filter(({ id }) =>
  ["ranks.varied.1-10.11-50", "archetypes.counterpuncher.artist", "attributes.lob"].includes(id),
);

function optionsFor(...args: string[]): MassTestOptions {
  const options = parseArgs(args);
  if (typeof options === "string") {
    throw new Error(options);
  }
  return options;
}

describe("parseArgs", () => {
  it("plays and saves everything as a trial by default", () => {
    expect(parseArgs([])).toEqual({
      seed: 1,
      matches: 1000,
      section: null,
      note: null,
      comparison: null,
      isAdopted: false,
      isSaved: true,
    });
  });

  it("reads all options", () => {
    const args = ["--seed", "4", "--matches", "50", "--notiz", "Lob schwächer"];
    expect(optionsFor(...args, "--vergleich", "x.json", "--uebernehmen")).toMatchObject({
      seed: 4,
      matches: 50,
      note: "Lob schwächer",
      comparison: "x.json",
      isAdopted: true,
      isSaved: true,
    });
    expect(optionsFor("--ohne-speichern").isSaved).toBe(false);
  });

  it.each([
    ["raenge", "ranks"],
    ["archetypen", "archetypes"],
    ["attribute", "attributes"],
  ])("never saves the section %s alone", (name, section) => {
    expect(optionsFor("--bereich", name)).toMatchObject({ section, isSaved: false });
  });

  it.each([
    [["--uebernehmen", "--bereich", "raenge"], "geht nicht zusammen mit „--bereich“"],
    [["--ohne-speichern", "--uebernehmen"], "geht nicht zusammen mit „--ohne-speichern“"],
    [["--bereich", "alles"], "Unbekannter Bereich „alles“"],
    [["--seed", "-1"], "Seed"],
    [["--matches", "0"], "Ungültige Zahl der Matches „0“"],
    [["--matches", "1.5"], "Ungültige Zahl der Matches"],
    [["--matches"], "fehlt der Wert"],
    [["--notiz", "--uebernehmen"], "fehlt der Wert"],
    [["--seed", "1", "--seed", "2"], "doppelt"],
    [["--tempo", "2"], "Unbekannte Option „--tempo“"],
  ])("rejects %j", (args, text) => {
    expect(parseArgs(args)).toContain(text);
  });
});

describe("runMassTest", () => {
  let folder: string;
  let surroundings: Surroundings;
  beforeEach(() => {
    folder = join(mkdtempSync(join(tmpdir(), "mass-test-")), "results");
    let minute = 0;
    surroundings = {
      folder,
      allPairings: SOME_PAIRINGS,
      balancing: BALANCING,
      now: () => {
        minute += 1;
        return new Date(Date.UTC(2026, 11, 29, 14, minute));
      },
      codeState: () => ({ commit: "abcdef0", hasUncommittedChanges: false }),
      showProgress: () => undefined,
    };
  });
  afterEach(() => {
    rmSync(join(folder, ".."), { recursive: true });
  });
  const run = (...args: string[]): string =>
    runMassTest(optionsFor("--matches", "1", ...args), surroundings);
  const readData = (name: string): Record<string, unknown> =>
    JSON.parse(readFileSync(join(folder, `${name}.json`), "utf8")) as Record<string, unknown>;

  const loadNewRun = (name: string): Extract<Run, { formatVersion: 2 }> => {
    const saved = loadRun(folder, name).run;
    if (saved.formatVersion !== 2) {
      throw new Error(`Expected a run with raw counts in ${name}.`);
    }
    return saved;
  };

  it("saves every complete run and compares it with the last adopted one", () => {
    const adopted = "2026-12-29-140100-uebernommen";
    expect(run("--uebernehmen", "--notiz", "Stand vor M5")).toContain(
      `Gespeichert: tools/mass-test-results/${adopted}.md`,
    );
    run();
    const text = run("--seed", "2");
    expect(readdirSync(folder)).toHaveLength(6);
    expect(text).toContain(`- **Vergleich mit:** ${adopted}`);
    expect(run("--vergleich", "2026-12-29-140200-versuch")).toContain(
      "- **Vergleich mit:** 2026-12-29-140200-versuch",
    );

    const data = readData(adopted);
    expect(data).toMatchObject({
      kind: "adopted",
      note: "Stand vor M5",
      seed: 1,
      matchesPerPairing: 1,
      codeState: { commit: "abcdef0" },
      balancing: BALANCING,
      players: {
        strengths: { "1-10": 78 },
        templates: { artist: {} },
        effectiveAttributes: EFFECTIVE_ATTRIBUTES,
        attributePairings: { baseStrength: 50, advantage: 15 },
      },
    });
    // The same seed measures the same, another seed does not.
    expect(readData("2026-12-29-140200-versuch")["measurements"]).toEqual(data["measurements"]);
    expect(readData("2026-12-29-140300-versuch")["measurements"]).not.toEqual(data["measurements"]);
  });

  it("saves the raw counts, from which the same figures follow exactly", () => {
    // More than one match, so that the differences between the batches count as well.
    runMassTest(optionsFor("--matches", "3"), surroundings);
    const { measurements, rawCounts } = loadNewRun("2026-12-29-140100-versuch");
    expect(Object.keys(rawCounts)).toEqual(SOME_PAIRINGS.map(({ id }) => id));
    expect(rawCounts["attributes.lob"]?.matches).toEqual([1, 1, 1]);
    expect(measureAll(fromRawCounts(rawCounts))).toEqual(measurements);
  });

  it("still compares with a run without raw counts", () => {
    run("--uebernehmen");
    const { rawCounts, ...old } = loadNewRun("2026-12-29-140100-uebernommen");
    expect(rawCounts).not.toEqual({});
    const date = "2026-12-30T00:00:00.000Z";
    const { name } = saveRun(folder, { ...old, formatVersion: 1, date }, "");
    const text = run("--ohne-speichern");
    expect(text).toContain(`- **Vergleich mit:** ${name}`);
    expect(text).toMatch(/\| Lob \|.*±0,0/);
  });

  it("a section alone plays the same matches as within the whole run", () => {
    const rowOf = (text: string): string | undefined =>
      text.split("\n").find((line) => line.startsWith("| Lob |"));
    const row = rowOf(run("--ohne-speichern"));
    expect(row).toBeDefined();
    expect(rowOf(run("--bereich", "attribute"))).toBe(row);
  });

  it("does not save a section or a run without saving", () => {
    expect(run("--bereich", "archetypen")).toContain("Konterspieler gegen Künstler");
    expect(run("--ohne-speichern")).toContain("## Wirkung der Attribute");
    expect(existsSync(folder)).toBe(false);
  });

  it("states time and code of the beginning, whatever changes during the run", () => {
    const calls: string[] = [];
    surroundings = {
      ...surroundings,
      codeState: () => {
        calls.push("codeState");
        return null;
      },
      showProgress: () => calls.push("match"),
    };
    run("--bereich", "archetypen");
    expect(calls).toEqual(["codeState", "match"]);
  });

  it("goes on if the engine breaks matches off", () => {
    surroundings = { ...surroundings, balancing: { ...BALANCING, maxShotsPerPoint: 1 } };
    expect(run("--bereich", "archetypen")).toContain("**Abgebrochene Matches:** 1.");
  });

  it("rejects an unknown comparison before the first match", () => {
    const showProgress = vi.fn();
    surroundings = { ...surroundings, showProgress };
    expect(() => run("--vergleich", "fehlt")).toThrow("Unknown run fehlt");
    expect(showProgress).not.toHaveBeenCalled();
  });
});

describe("main", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  it("prints the report of a section", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    main(["--bereich", "archetypen", "--matches", "1"]);
    expect(log.mock.calls.join("\n")).toContain("# Massentest");
    expect(process.exitCode).toBeUndefined();
  });

  it("explains itself after invalid arguments", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    main(["--hilfe"]);
    expect(error.mock.calls.join("\n")).toContain("Aufruf: pnpm tool mass-test");
    expect(process.exitCode).toBe(1);
  });
});
