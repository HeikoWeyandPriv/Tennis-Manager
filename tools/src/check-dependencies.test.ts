import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findDependencyProblems, readDeclaredDependencies } from "./check-dependencies.ts";

const approved = [{ name: "react", reason: "checked" }];

describe("findDependencyProblems", () => {
  it("accepts exactly the approved dependencies", () => {
    expect(findDependencyProblems("packages/app", ["react"], approved)).toEqual([]);
  });

  it("reports a dependency that is not approved", () => {
    expect(findDependencyProblems("packages/app", ["react", "axios"], approved)).toEqual([
      "packages/app: Abhängigkeit axios ist nicht freigegeben",
    ]);
  });

  it("reports an approved dependency that is no longer used", () => {
    expect(findDependencyProblems("packages/app", [], approved)).toEqual([
      "packages/app: freigegebene Abhängigkeit react wird nicht mehr verwendet",
    ]);
  });
});

describe("readDeclaredDependencies", () => {
  let root = "";

  const writeManifest = (content: string): void => {
    mkdirSync(join(root, "pkg"), { recursive: true });
    writeFileSync(join(root, "pkg", "package.json"), content);
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "check-dependencies-"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("reads the runtime dependencies, not the dev dependencies", () => {
    writeManifest(
      JSON.stringify({ dependencies: { react: "^19" }, devDependencies: { vitest: "^5" } }),
    );
    expect(readDeclaredDependencies(root, "pkg")).toEqual(["react"]);
  });

  it("returns nothing when a package has no dependencies", () => {
    writeManifest(JSON.stringify({ devDependencies: { vitest: "^5" } }));
    expect(readDeclaredDependencies(root, "pkg")).toEqual([]);
  });

  it("fails for a manifest that is not an object", () => {
    writeManifest("null");
    expect(() => readDeclaredDependencies(root, "pkg")).toThrow("Invalid package.json in pkg");
  });

  it("fails for dependencies that are not an object", () => {
    writeManifest(JSON.stringify({ dependencies: "react" }));
    expect(() => readDeclaredDependencies(root, "pkg")).toThrow(
      'Invalid "dependencies" in pkg/package.json',
    );
  });
});
