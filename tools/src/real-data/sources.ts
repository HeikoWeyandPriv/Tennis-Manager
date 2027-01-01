/**
 * Where the real data (Echte Daten) comes from. The files lie outside of this repository, and the
 * script never loads them from the internet (ADR 0019); tools/README.md describes how to get them.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Level } from "../mass-test/benchmarks.ts";
import { CHARTED_MATCH_COLUMNS, CHARTED_POINT_COLUMNS } from "./count-rallies.ts";
import { countChartedPoint, emptyRallyCounts, isChartedMatchCounted } from "./count-rallies.ts";
import type { RallyCounts } from "./count-rallies.ts";
import { countMatch, emptyMatchCounts, MATCH_COLUMNS } from "./count-matches.ts";
import type { MatchCounts } from "./count-matches.ts";
import { readRows } from "./csv.ts";

export type Source = {
  readonly folder: string;
  readonly title: string;
  readonly url: string;
  /** The targets in docs/design/balancing.md come from exactly this state. */
  readonly commit: string;
  readonly date: string;
};

export const MATCH_SOURCE: Source = {
  folder: "tennis-sackmann-archive",
  title: "Matches und Ränge: Jeff Sackmann / Tennis Abstract (Archivkopie)",
  url: "https://github.com/Aneeshers/tennis-sackmann-archive",
  commit: "83733587353df8a41f2fd4f516147d5aa83f5a8d",
  date: "25.06.2026",
};
export const RALLY_SOURCE: Source = {
  folder: "tennis_MatchChartingProject",
  title: "Ballwechsel: Match Charting Project (Jeff Sackmann und Freiwillige)",
  url: "https://github.com/JeffSackmann/tennis_MatchChartingProject",
  commit: "4d704ceefc1348940b5daaab15d8c424ee21d984",
  date: "09.12.2026",
};
export const SOURCES = [MATCH_SOURCE, RALLY_SOURCE] as const;

export const FIRST_YEAR = 2015;
const LAST_YEAR = 2026;

/** Name of the series of files and the level of its tournaments. */
const MATCH_SERIES: readonly (readonly [string, (tourneyLevel: string) => Level | null])[] = [
  ["atp_matches_", () => "atp"],
  // Also holds the qualifying of ATP tournaments, which belongs to no level.
  ["atp_matches_qual_chall_", (level) => (level === "C" ? "challenger" : null)],
  ["atp_matches_futures_", () => "itf"],
];

const years = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, index) => FIRST_YEAR + index);
const MATCH_FILES = MATCH_SERIES.flatMap(([name, levelOf]) =>
  years.map((year) => ({
    path: join(MATCH_SOURCE.folder, "atp", `${name}${String(year)}.csv`),
    levelOf,
  })),
);
const CHARTED_MATCH_FILE = join(RALLY_SOURCE.folder, "charting-m-matches.csv");
const CHARTED_POINT_FILES = ["2010s", "2020s"].map((decade) =>
  join(RALLY_SOURCE.folder, `charting-m-points-${decade}.csv`),
);

/** All files the script reads, relative to the data folder. */
export const DATA_FILES: readonly string[] = [
  ...MATCH_FILES.map(({ path }) => path),
  CHARTED_MATCH_FILE,
  ...CHARTED_POINT_FILES,
];

export const missingFiles = (folder: string): string[] =>
  DATA_FILES.filter((path) => !existsSync(join(folder, path)));

/** Commit of a source; `null` if the folder is no clone, e.g. an unpacked archive. */
export function readCommit(folder: string, source: Source): string | null {
  const path = join(folder, source.folder);
  // Without this check git would answer for a repository further up.
  if (!existsSync(join(path, ".git"))) {
    return null;
  }
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: path,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    // Without git the analysis is still useful; the output says that the state is unknown.
    return null;
  }
}

export function countMatches(folder: string): MatchCounts {
  const counts = emptyMatchCounts();
  for (const { path, levelOf } of MATCH_FILES) {
    for (const row of readRows(readFileSync(join(folder, path), "utf8"), MATCH_COLUMNS)) {
      countMatch(counts, row, levelOf(row.tourney_level));
    }
  }
  return counts;
}

export type ChartedCounts = { readonly matches: number; readonly rallies: RallyCounts };

export function countRallies(folder: string): ChartedCounts {
  const matches = new Set<string>();
  const matchText = readFileSync(join(folder, CHARTED_MATCH_FILE), "utf8");
  for (const row of readRows(matchText, CHARTED_MATCH_COLUMNS)) {
    if (isChartedMatchCounted(row, FIRST_YEAR)) {
      matches.add(row.match_id);
    }
  }
  // Some listed matches have no points.
  const counted = new Set<string>();
  const rallies = emptyRallyCounts();
  for (const path of CHARTED_POINT_FILES) {
    for (const row of readRows(readFileSync(join(folder, path), "utf8"), CHARTED_POINT_COLUMNS)) {
      if (matches.has(row.match_id)) {
        counted.add(row.match_id);
        countChartedPoint(rallies, row);
      }
    }
  }
  return { matches: counted.size, rallies };
}
