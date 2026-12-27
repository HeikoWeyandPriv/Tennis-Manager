// Checks the runtime dependencies of engine, match-text and app against an approved list
// (ADR 0019; Issue #129): no dependency that accesses the network at runtime.
// Runs as part of `pnpm lint`: `pnpm tool check-dependencies`.
// How a new dependency is checked and added: docs/architecture/code-conventions.md §6.
// Only `dependencies` are checked, not `optionalDependencies` or `peerDependencies`.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/** An approved runtime dependency and why it does not access the network. */
export type ApprovedDependency = { readonly name: string; readonly reason: string };

/**
 * Approved runtime dependencies (`dependencies`, not `devDependencies`) per package.
 * Every entry was checked as described in the code conventions (§6).
 */
const APPROVED_DEPENDENCIES: {
  readonly [packageDir: string]: readonly ApprovedDependency[];
} = {
  "packages/engine": [],
  "packages/match-text": [],
  "packages/app": [
    {
      name: "@tennis-manager/config",
      reason: "own workspace package with balancing values, no network access (ADR 0013, 0019)",
    },
    {
      name: "@tennis-manager/engine",
      reason: "own workspace package, no network access (ADR 0003, 0019)",
    },
    {
      name: "@tennis-manager/match-text",
      reason: "own workspace package with texts, no network access (ADR 0019, 0020)",
    },
    {
      name: "pixi.js",
      reason:
        "2D drawing (ADR 0006); loads files only through its Assets API, which the app does not use",
    },
    { name: "react", reason: "UI library (ADR 0005), renders locally, no network access" },
    { name: "react-dom", reason: "DOM renderer of React (ADR 0005), no network access" },
    {
      name: "zustand",
      reason: "state of the user interface (ADR 0005), plain functions, no network access",
    },
  ],
};

/**
 * Compares the declared dependencies of one package with its approved list.
 * Returns one message per unapproved or no longer used entry.
 */
export function findDependencyProblems(
  packageDir: string,
  declared: readonly string[],
  approved: readonly ApprovedDependency[],
): string[] {
  const approvedNames = approved.map((entry) => entry.name);
  const unapproved = declared
    .filter((name) => !approvedNames.includes(name))
    .map((name) => `${packageDir}: Abhängigkeit ${name} ist nicht freigegeben`);
  const unused = approvedNames
    .filter((name) => !declared.includes(name))
    .map((name) => `${packageDir}: freigegebene Abhängigkeit ${name} wird nicht mehr verwendet`);
  return [...unapproved, ...unused];
}

/** Repository root, resolved from this file's location (`tools/src/`). */
const REPOSITORY_ROOT = resolve(import.meta.dirname, "..", "..");

/** Reads the names in `dependencies` of a package's `package.json`. */
export function readDeclaredDependencies(root: string, packageDir: string): string[] {
  const manifest: unknown = JSON.parse(
    readFileSync(join(root, packageDir, "package.json"), "utf8"),
  );
  if (typeof manifest !== "object" || manifest === null) {
    throw new Error(`Invalid package.json in ${packageDir}`);
  }
  const dependencies: unknown = "dependencies" in manifest ? manifest.dependencies : undefined;
  if (dependencies === undefined) {
    return [];
  }
  if (typeof dependencies !== "object" || dependencies === null) {
    throw new Error(`Invalid "dependencies" in ${packageDir}/package.json`);
  }
  return Object.keys(dependencies);
}

export function main(args: string[]): void {
  if (args.length > 0) {
    console.error("Aufruf: pnpm tool check-dependencies  (ohne Argumente)");
    process.exitCode = 1;
    return;
  }
  const problems = Object.entries(APPROVED_DEPENDENCIES).flatMap(([packageDir, approved]) =>
    findDependencyProblems(
      packageDir,
      readDeclaredDependencies(REPOSITORY_ROOT, packageDir),
      approved,
    ),
  );
  if (problems.length > 0) {
    console.error("Laufzeit-Abhängigkeiten weichen von der Freigabeliste ab (ADR 0019):");
    for (const problem of problems) {
      console.error(`  ${problem}`);
    }
    console.error("Verfahren für neue Abhängigkeiten: docs/architecture/code-conventions.md §6.");
    process.exitCode = 1;
    return;
  }
  console.log("Laufzeit-Abhängigkeiten geprüft: alle freigegeben.");
}
