import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BALANCING } from "@tennis-manager/config";
import { lastAdoptedRun, loadRun, runName, saveRun } from "./history.ts";
import type { Run } from "./history.ts";
import { PAIRINGS } from "./pairings.ts";
import { toRawCounts } from "./raw-counts.ts";
import { emptyTally } from "./tally.ts";

const RUN: Run = {
  formatVersion: 1,
  kind: "trial",
  date: "2026-12-29T14:05:12.345Z",
  codeState: { commit: "abc1234", hasUncommittedChanges: false },
  seed: 1,
  matchesPerPairing: 1000,
  note: "Notiz",
  measurements: { "winRates.even.1-10.11-50": { value: 74, standardError: 1 } },
  brokenOff: [],
  balancing: BALANCING,
  players: {},
};

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "mass-test-"));
});
afterEach(() => {
  rmSync(folder, { recursive: true });
});

it("names a run by its time and kind", () => {
  expect(runName(RUN)).toBe("2026-12-29-140512-versuch");
  expect(runName({ ...RUN, kind: "adopted" })).toBe("2026-12-29-140512-uebernommen");
});

describe("saveRun", () => {
  it("writes data and report and reads the same data again", () => {
    const results = join(folder, "new", "results");
    const { name } = saveRun(results, RUN, "# Bericht\n");
    expect(readdirSync(results)).toEqual([`${name}.json`, `${name}.md`]);
    expect(readFileSync(join(results, `${name}.md`), "utf8")).toBe("# Bericht\n");
    expect(loadRun(results, name)).toEqual({ name, run: RUN });
  });

  it("writes the raw counts of every pairing on one line and reads them again", () => {
    const pairings = PAIRINGS.slice(0, 2);
    const batches = [emptyTally(), { ...emptyTally(), points: 7 }];
    const rawCounts = toRawCounts(pairings.map((pairing) => ({ pairing, batches })));
    const run: Run = { ...RUN, formatVersion: 2, rawCounts };
    const { name } = saveRun(folder, run, "");
    expect(loadRun(folder, name).run).toEqual(run);
    const lines = readFileSync(join(folder, `${name}.json`), "utf8").split("\n");
    const countLines = lines.filter((line) => line.includes('"points":[0,7]'));
    expect(countLines.map((line) => line.trim().split(":")[0])).toEqual(
      pairings.map(({ id }) => JSON.stringify(id)),
    );
  });

  it("never overwrites a run", () => {
    const { name } = saveRun(folder, RUN, "alt");
    expect(() => saveRun(folder, { ...RUN, seed: 2 }, "neu")).toThrow("EEXIST");
    expect(loadRun(folder, name).run.seed).toBe(1);
    expect(readFileSync(join(folder, `${name}.md`), "utf8")).toBe("alt");
  });
});

describe("lastAdoptedRun", () => {
  it("finds the newest adopted run and passes over later trials", () => {
    const save = (kind: Run["kind"], date: string): string =>
      saveRun(folder, { ...RUN, kind, date }, "").name;
    save("adopted", "2027-01-02T00:00:00.000Z");
    const expected = save("adopted", "2027-01-10T00:00:00.000Z");
    save("adopted", "2026-12-30T00:00:00.000Z");
    save("trial", "2027-02-01T00:00:00.000Z");
    expect(lastAdoptedRun(folder)?.name).toBe(expected);
  });

  it("is null without an adopted run or without the folder", () => {
    saveRun(folder, RUN, "");
    expect(lastAdoptedRun(folder)).toBeNull();
    expect(lastAdoptedRun(join(folder, "missing"))).toBeNull();
  });
});

describe("loadRun", () => {
  it.each(["", ".md", ".json"])("accepts the name with the ending „%s“ and a path", (ending) => {
    const { name } = saveRun(folder, RUN, "");
    expect(loadRun(folder, `${name}${ending}`).name).toBe(name);
    expect(loadRun(folder, `tools/mass-test-results/${name}${ending}`).name).toBe(name);
  });

  it("rejects unknown runs and other files", () => {
    expect(() => loadRun(folder, "fehlt")).toThrow("Unknown run fehlt");
    writeFileSync(join(folder, "anderes.json"), "{}");
    expect(() => loadRun(folder, "anderes")).toThrow("Invalid run");
  });
});
