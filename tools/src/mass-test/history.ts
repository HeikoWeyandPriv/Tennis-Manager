/**
 * History of the mass test: every complete run stays as a file with all its data and a report
 * to read (docs/design/balancing.md, "Massentest"; issue #205). Nothing is ever overwritten.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { Balancing } from "@tennis-manager/engine";
import type { Measurements } from "./figures.ts";
import type { BrokenOffMatch } from "./play.ts";
import type { RawCounts } from "./raw-counts.ts";

/** A trial, unless the project owner adopts the values of the run on purpose. */
export type RunKind = "trial" | "adopted";

/** State of the code a run was made with; `null` if git does not tell. */
export type CodeState = {
  readonly commit: string;
  readonly hasUncommittedChanges: boolean;
} | null;

type RunData = {
  readonly kind: RunKind;
  /** ISO 8601, UTC. */
  readonly date: string;
  readonly codeState: CodeState;
  readonly seed: number;
  readonly matchesPerPairing: number;
  readonly note: string | null;
  readonly measurements: Measurements;
  readonly brokenOff: readonly BrokenOffMatch[];
  readonly balancing: Balancing;
  /** All values that decide the players: test players, archetypes and attribute pairings. */
  readonly players: unknown;
};

/**
 * Everything about a run, so that later evaluations need nothing else. Plain data. The raw counts
 * are saved since format version 2 (issue #223).
 */
export type Run = RunData &
  ({ readonly formatVersion: 1 } | { readonly formatVersion: 2; readonly rawCounts: RawCounts });

/** A run together with the name of its files, without extension. */
export type SavedRun = { readonly name: string; readonly run: Run };

const DATA_EXTENSION = ".json";
const REPORT_EXTENSION = ".md";
const KIND_NAMES: { readonly [K in RunKind]: string } = {
  trial: "versuch",
  adopted: "uebernommen",
};

/** Name that sorts by time, e.g. `2026-12-29-140512-versuch`. */
export function runName({ date, kind }: Pick<Run, "date" | "kind">): string {
  const [day = "", time = ""] = date.split("T");
  return `${day}-${time.slice(0, 8).replaceAll(":", "")}-${KIND_NAMES[kind]}`;
}

function readRun(folder: string, name: string): SavedRun {
  const file = join(folder, `${name}${DATA_EXTENSION}`);
  const content: unknown = JSON.parse(readFileSync(file, "utf8"));
  if (typeof content !== "object" || content === null || !("measurements" in content)) {
    throw new Error(`Invalid run ${file}: expected the data of a mass test.`);
  }
  // Only this module writes these files; the check above finds other files in the folder.
  return { name, run: content as Run };
}

/** Finds a run by its name, also given as file name or path. */
export function loadRun(folder: string, file: string): SavedRun {
  const name = basename(file).replace(/\.(json|md)$/, "");
  if (!existsSync(join(folder, `${name}${DATA_EXTENSION}`))) {
    throw new Error(`Unknown run ${file}: expected a file in ${folder}.`);
  }
  return readRun(folder, name);
}

/** The run whose values count, i.e. the last adopted one; `null` before the first. */
export function lastAdoptedRun(folder: string): SavedRun | null {
  if (!existsSync(folder)) {
    return null;
  }
  const names = readdirSync(folder)
    .filter((file) => file.endsWith(`-${KIND_NAMES.adopted}${DATA_EXTENSION}`))
    .map((file) => file.slice(0, -DATA_EXTENSION.length))
    .sort();
  const last = names.at(-1);
  return last === undefined ? null : readRun(folder, last);
}

/**
 * The data as JSON, indented and easy to read. Only the raw counts stand on one line per pairing:
 * they are more than 80,000 numbers, and each would get its own line.
 */
function formatData(run: Run): string {
  if (run.formatVersion === 1) {
    return `${JSON.stringify(run, null, 2)}\n`;
  }
  const { rawCounts, ...data } = run;
  const text = JSON.stringify(data, null, 2);
  const lines = Object.entries(rawCounts).map(
    ([id, counts]) => `    ${JSON.stringify(id)}: ${JSON.stringify(counts)}`,
  );
  const withoutEnd = text.slice(0, -"\n}".length);
  return `${withoutEnd},\n  "rawCounts": {\n${lines.join(",\n")}\n  }\n}\n`;
}

/** Saves data and report. Throws if the files already exist, so that no run gets lost. */
export function saveRun(folder: string, run: Run, report: string): SavedRun {
  const name = runName(run);
  mkdirSync(folder, { recursive: true });
  const options = { flag: "wx" } as const;
  writeFileSync(join(folder, `${name}${DATA_EXTENSION}`), formatData(run), options);
  writeFileSync(join(folder, `${name}${REPORT_EXTENSION}`), report, options);
  return { name, run };
}
