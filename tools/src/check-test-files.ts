// Checks where test files live (Code-Konventionen, Testdateien; Issue #124):
// every `<name>.test.ts(x)` lies next to a source file `<name>.ts(x)`.
// Runs as part of `pnpm lint`: `pnpm tool check-test-files`.
import { existsSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";

/** Source roots that are checked, relative to the repository root. */
export const SOURCE_ROOTS: readonly string[] = [
  "packages/engine/src",
  "packages/app/src",
  "tools/src",
  "config/src",
];

/** Files that may contain "test" in their name without being a test file. */
export const ALLOWED_EXCEPTIONS: readonly string[] = ["packages/app/src/test-setup.ts"];

const TEST_FILE = /^(?<name>.+)\.test\.(?<ext>tsx?)$/;

/** Other common test layouts that the conventions do not allow. */
function looksLikeTestFile(file: string, base: string): boolean {
  return /\.spec\.tsx?$/.test(base) || /^tests?[-_.]/i.test(base) || file.includes("/__tests__/");
}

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
    } else if (looksLikeTestFile(file, base) && !ALLOWED_EXCEPTIONS.includes(file)) {
      problems.push(`${file}: Testdateien heißen <name>.test.ts(x), Testhilfen sind nicht erlaubt`);
    }
  }
  return problems;
}

function listFiles(root: string, sourceRoot: string): string[] {
  const absolute = join(root, sourceRoot);
  if (!existsSync(absolute)) {
    return [];
  }
  return readdirSync(absolute, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split("\\").join("/"));
}

export function main(): void {
  const root = resolve(import.meta.dirname, "..", "..");
  const files = SOURCE_ROOTS.flatMap((sourceRoot) => listFiles(root, sourceRoot));
  const problems = findMisplacedTestFiles(files, (path) => existsSync(join(root, path)));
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
