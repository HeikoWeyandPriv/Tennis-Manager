import { describe, expect, it } from "vitest";
import { findMisplacedTestFiles, listFiles, REPOSITORY_ROOT } from "./check-test-files.ts";

const existing = (paths: readonly string[]) => (path: string) => paths.includes(path);

describe("findMisplacedTestFiles", () => {
  it("accepts a test next to its .ts or .tsx source", () => {
    const files = ["a/match.ts", "a/match.test.ts", "b/App.tsx", "b/App.test.tsx"];
    expect(findMisplacedTestFiles(files, existing(files))).toEqual([]);
  });

  it("reports a test without a source file of the same name", () => {
    const files = ["a/match.ts", "a/matches.test.ts"];
    expect(findMisplacedTestFiles(files, existing(files))).toEqual([
      "a/matches.test.ts: keine Quelldatei matches.ts(x) im selben Ordner",
    ]);
  });

  it("reports a test whose source lies in another folder", () => {
    const files = ["packages/engine/src/match.ts", "packages/engine/tests/match.test.ts"];
    expect(findMisplacedTestFiles(files, existing(files))).toEqual([
      "packages/engine/tests/match.test.ts: keine Quelldatei match.ts(x) im selben Ordner",
    ]);
  });

  it("reports spec files and files in a __tests__ folder", () => {
    const files = ["a/match.ts", "a/match.spec.ts", "a/__tests__/rng.ts"];
    expect(findMisplacedTestFiles(files, existing(files))).toEqual([
      "a/match.spec.ts: Testdateien heißen <name>.test.ts(x) und liegen neben ihrer Quelldatei",
      "a/__tests__/rng.ts: Testdateien heißen <name>.test.ts(x) und liegen neben ihrer Quelldatei",
    ]);
  });

  it("leaves other files alone, including test setup files and test helpers", () => {
    const files = [
      "packages/app/src/test-setup.ts",
      "a/test-utils.ts",
      "tools/src/check-test-files.ts",
    ];
    expect(findMisplacedTestFiles(files, existing(files))).toEqual([]);
  });
});

describe("listFiles", () => {
  it("finds known files of the real repository outside src/ and skips node_modules", () => {
    const files = listFiles(REPOSITORY_ROOT, "packages/engine");
    expect(files).toContain("packages/engine/src/index.ts");
    expect(files).toContain("packages/engine/src/index.test.ts");
    expect(files).toContain("packages/engine/vitest.config.ts");
    expect(files.some((file) => file.includes("node_modules"))).toBe(false);
  });

  it("fails for a missing package folder instead of finding nothing", () => {
    expect(() => listFiles(REPOSITORY_ROOT, "packages/engin")).toThrow(
      "Package folder not found: packages/engin",
    );
  });
});
