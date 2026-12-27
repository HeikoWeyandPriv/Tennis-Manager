// Checks where test files live (code conventions §2, "Testdateien"; Issue #124):
// every `<name>.test.ts(x)` lies next to a source file `<name>.ts(x)`, and other
// test layouts (`*.spec.ts(x)`, `__tests__` folders) are not used.
// Runs as part of `pnpm lint`: `pnpm tool check-test-files`.
import { existsSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";

/**
 * Package folders that are searched completely, relative to the repository root.
 * Whole folders, not only `src/`, so that a test placed elsewhere is found too.
 */
const PACKAGE_ROOTS: readonly string[] = [
  "packages/engine",
  "packages/match-text",
  "packages/app",
  "tools",
  "config",
];

/** Folders with installed or generated files that are never checked. */
const SKIPPED_FOLDERS: readonly string[] = ["node_modules", "dist", "coverage"];

const TEST_FILE = /^(?<name>.+)\.test\.(?<ext>tsx?)$/;
const SPEC_FILE = /\.spec\.tsx?$/;

/**
 * Returns one message per misplaced file. `files` are paths relative to the
 * repository root with `/` as separator; `exists` tells whether a path exists.
 */
export function findMisplacedTestFiles(
  files: readonly string[],
  exists: (path: string) => boolean,
): string[] {
  const problems: string[] = [];
  for (const file of files) {
    const slash = file.lastIndexOf("/");
    const dir = file.slice(0, slash + 1);
    const base = file.slice(slash + 1);
    const match = TEST_FILE.exec(base);
    if (match?.groups !== undefined) {
      const name = match.groups["name"];
      if (!exists(`${dir}${name}.ts`) && !exists(`${dir}${name}.tsx`)) {
        problems.push(`${file}: keine Quelldatei ${name}.ts(x) im selben Ordner`);
      }
    } else if (SPEC_FILE.test(base) || file.includes("/__tests__/")) {
      problems.push(
        `${file}: Testdateien heißen <name>.test.ts(x) und liegen neben ihrer Quelldatei`,
      );
    }
  }
  return problems;
}

/**
 * Lists all `.ts`/`.tsx` files below `packageRoot`, relative to `root`.
 * A missing package folder is an error: a typo must not turn the check green.
 */
export function listFiles(root: string, packageRoot: string): string[] {
  const absolute = join(root, packageRoot);
  if (!existsSync(absolute)) {
    throw new Error(`Package folder not found: ${packageRoot}`);
  }
  return readdirSync(absolute, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split("\\").join("/"))
    .filter((file) => !file.split("/").some((part) => SKIPPED_FOLDERS.includes(part)));
}

/** Repository root, resolved from this file's location (`tools/src/`). */
export const REPOSITORY_ROOT = resolve(import.meta.dirname, "..", "..");

export function main(args: string[]): void {
  if (args.length > 0) {
    console.error("Aufruf: pnpm tool check-test-files  (ohne Argumente)");
    process.exitCode = 1;
    return;
  }
  const files = PACKAGE_ROOTS.flatMap((packageRoot) => listFiles(REPOSITORY_ROOT, packageRoot));
  const problems = findMisplacedTestFiles(files, (path) => existsSync(join(REPOSITORY_ROOT, path)));
  if (problems.length > 0) {
    console.error("Testablage verletzt (Code-Konventionen, Testdateien):");
    for (const problem of problems) {
      console.error(`  ${problem}`);
    }
    process.exitCode = 1;
    return;
  }
  console.log(`Testablage geprüft: ${String(files.length)} Dateien in Ordnung.`);
}
