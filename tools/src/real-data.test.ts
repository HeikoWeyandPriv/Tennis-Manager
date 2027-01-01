import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyseRealData, describeMissingFiles, main, parseArgs } from "./real-data.ts";
import { MATCH_COLUMNS } from "./real-data/count-matches.ts";
import { DATA_FILES, MATCH_SOURCE, readCommit } from "./real-data/sources.ts";

let folder = "";
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "real-data-"));
});
afterEach(() => {
  rmSync(folder, { recursive: true });
  process.exitCode = undefined;
  vi.restoreAllMocks();
});

function write(path: string, lines: readonly string[]): void {
  mkdirSync(dirname(join(folder, path)), { recursive: true });
  writeFileSync(join(folder, path), `${lines.join("\n")}\n`);
}

/** All files with their header only. */
function writeEmptyData(): void {
  for (const path of DATA_FILES) {
    const columns = path.includes("charting-m-points")
      ? "match_id,1st,2nd"
      : path.includes("charting-m-matches")
        ? "match_id,Date,Surface"
        : MATCH_COLUMNS.join(",");
    write(path, [columns]);
  }
}

describe("parseArgs", () => {
  it("reads the folder", () => {
    expect(parseArgs(["--daten", "../daten"])).toEqual({ folder: "../daten" });
  });
  it.each([
    [[], "„--daten“ fehlt."],
    [["--daten"], "Für „--daten“ fehlt der Wert."],
    [["--daten", ""], "Für „--daten“ fehlt der Wert."],
    [["--daten", "--mehr"], "Für „--daten“ fehlt der Wert."],
    [["--ordner", "x"], "Unbekannte Option „--ordner“."],
    [["--daten", "x", "--mehr"], "Unbekannte Option „--mehr“."],
    [["--daten", "x", "--daten", "y"], "„--daten“ ist doppelt angegeben."],
  ])("explains %j", (args, text) => {
    expect(parseArgs(args)).toBe(text);
  });
});

describe("missing data", () => {
  it("is named with a hint to the instructions", () => {
    const text = describeMissingFiles(folder);
    expect(text).toContain(DATA_FILES[0]);
    expect(text).toContain(`und ${String(DATA_FILES.length - 5)} weitere Dateien`);
    expect(text).toContain("tools/README.md");
  });

  it("ends the script with an error and without a report", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    main(["--daten", folder]);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("fehlen Daten"));
    expect(log).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
  });
});

describe("main", () => {
  it("prints the report", () => {
    writeEmptyData();
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    main(["--daten", folder]);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("# Zielgrößen aus echten Daten"));
    expect(process.exitCode).toBeUndefined();
  });

  it("explains wrong arguments", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    main([]);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("Aufruf: pnpm tool real-data"));
    expect(process.exitCode).toBe(1);
  });

  it("explains unreadable data", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    writeEmptyData();
    write(DATA_FILES[0] ?? "", ["something else"]);
    main(["--daten", folder]);
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/^Fehler: Column surface/));
    expect(process.exitCode).toBe(1);
  });
});

describe("readCommit", () => {
  const git = (path: string, ...args: string[]): string => {
    const author = ["-c", "user.name=Test", "-c", "user.email=test@example.com"];
    return execFileSync("git", [...author, "-c", "commit.gpgsign=false", ...args], {
      cwd: path,
      encoding: "utf8",
    }).trim();
  };
  const createCommits = (path: string): string => {
    git(path, "init", "--quiet");
    git(path, "commit", "--quiet", "--allow-empty", "-m", "First");
    git(path, "commit", "--quiet", "--allow-empty", "-m", "Second");
    return git(path, "rev-parse", "HEAD");
  };

  it("names the checked out commit", () => {
    const path = join(folder, MATCH_SOURCE.folder);
    mkdirSync(path);
    const commit = createCommits(path);
    expect(readCommit(folder, MATCH_SOURCE)).toBe(commit);
  });

  it("does not take the commit of a repository further up", () => {
    mkdirSync(join(folder, MATCH_SOURCE.folder));
    createCommits(folder);
    expect(readCommit(folder, MATCH_SOURCE)).toBeNull();
  });
});

describe("analyseRealData", () => {
  it("assigns the files to the levels and joins points with their matches", () => {
    writeEmptyData();
    expect(describeMissingFiles(folder)).toBeNull();
    const numbers = "1,2,100,60,45,15,10,0,2";
    const row = (level: string): string => `Hard,${level},6-4 6-4,3,5,40,${numbers},${numbers}`;
    const header = MATCH_COLUMNS.join(",");
    const atp = "tennis-sackmann-archive/atp/atp_matches_";
    write(`${atp}2020.csv`, [header, row("A")]);
    // The last three are the qualifying of ATP tournaments.
    write(`${atp}qual_chall_2021.csv`, [header, row("C"), row("C"), row("A"), row("G"), row("M")]);
    write(`${atp}futures_2025.csv`, [header, row("15"), row("25"), row("15")]);
    const charting = "tennis_MatchChartingProject/charting-m-";
    write(`${charting}matches.csv`, [
      "match_id,Date,Surface",
      "a,20200101,Hard",
      "b,20200101,Clay",
      "without points,20200101,Hard",
    ]);
    write(`${charting}points-2020s.csv`, ["match_id,1st,2nd", "a,6*,", "a,6f28b1*,", "b,6*,"]);

    const text = analyseRealData(folder);
    expect(text).toMatch(/1–10 gegen 11–50 \| 74 \| 100,0 .* \| 9 \|/);
    expect(text).toMatch(/ATP: Punkte bei eigenem Aufschlag .* 60,00 .* \| 1 \|/);
    expect(text).toMatch(/Challenger: Punkte bei eigenem Aufschlag .* \| 2 \|/);
    expect(text).toMatch(/ITF: Punkte bei eigenem Aufschlag .* \| 3 \|/);
    expect(text).toMatch(/Schläge im Schnitt \| 4,7 \| 2,00 .* \| 2 \|/);
    expect(text).toContain("aus 1 Matches");
    expect(text).toContain("Datenstand unbekannt");
  });
});
