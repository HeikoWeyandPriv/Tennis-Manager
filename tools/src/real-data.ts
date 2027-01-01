// Real data (Echte Daten): calculates the targets in docs/design/balancing.md from real matches
// (issue #204). It reads a folder with the data and never loads anything (ADR 0019). It only runs
// when it is called, never in `pnpm test` or the CI.
//   pnpm tool real-data --daten <Ordner>
import { resolve } from "node:path";
import { formatRealData, realDataGroups } from "./real-data/report.ts";
import {
  countMatches,
  countRallies,
  missingFiles,
  readCommit,
  SOURCES,
} from "./real-data/sources.ts";

const DATA_OPTION = "--daten";
const USAGE = [
  "Aufruf: pnpm tool real-data --daten <Ordner>",
  "  --daten <Ordner>   Ordner mit den Klonen der beiden Daten-Repositories",
].join("\n");
const HELP = "Woher die Daten kommen, steht in tools/README.md, Abschnitt „real-data“.";
/** Enough to see which part of the data is missing. */
const MAX_LISTED = 5;

export type RealDataOptions = { readonly folder: string };

/** Reads the arguments; returns an error text in German if they are invalid. */
export function parseArgs(args: readonly string[]): RealDataOptions | string {
  const [name, value, ...rest] = args;
  if (name === undefined) {
    return `„${DATA_OPTION}“ fehlt.`;
  }
  if (name !== DATA_OPTION) {
    return `Unbekannte Option „${name}“.`;
  }
  if (value === undefined || value === "" || value.startsWith("--")) {
    return `Für „${DATA_OPTION}“ fehlt der Wert.`;
  }
  const next = rest[0];
  if (next !== undefined) {
    return next === DATA_OPTION
      ? `„${DATA_OPTION}“ ist doppelt angegeben.`
      : `Unbekannte Option „${next}“.`;
  }
  return { folder: value };
}

/** German text about the missing files; `null` if the folder holds everything. */
export function describeMissingFiles(folder: string): string | null {
  const missing = missingFiles(folder);
  if (missing.length === 0) {
    return null;
  }
  const more = missing.length - MAX_LISTED;
  return [
    `In „${folder}“ fehlen Daten:`,
    ...missing.slice(0, MAX_LISTED).map((path) => `  ${path}`),
    ...(more > 0 ? [`  … und ${String(more)} weitere Dateien`] : []),
    HELP,
  ].join("\n");
}

export const analyseRealData = (folder: string): string =>
  formatRealData(
    realDataGroups(countMatches(folder), countRallies(folder)),
    SOURCES.map((source) => readCommit(folder, source)),
  );

export function main(args: string[]): void {
  const options = parseArgs(args);
  if (typeof options === "string") {
    console.error(`${options}\n${USAGE}`);
    process.exitCode = 1;
    return;
  }
  const folder = resolve(options.folder);
  const missing = describeMissingFiles(folder);
  if (missing !== null) {
    console.error(missing);
    process.exitCode = 1;
    return;
  }
  try {
    console.log(analyseRealData(folder));
  } catch (error) {
    console.error(`Fehler: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
