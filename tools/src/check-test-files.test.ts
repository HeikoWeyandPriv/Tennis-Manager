import { describe, expect, it } from "vitest";
import { findMisplacedTestFiles } from "./check-test-files.ts";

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
    const files = ["a/match.ts", "b/match.test.ts"];
    expect(findMisplacedTestFiles(files, existing(files))).toHaveLength(1);
  });

  it("reports spec files and loose test helpers", () => {
    const files = ["a/match.ts", "a/match.spec.ts", "a/test-utils.ts"];
    expect(findMisplacedTestFiles(files, existing(files))).toEqual([
      "a/match.spec.ts: Testdateien heißen <name>.test.ts(x), Testhilfen sind nicht erlaubt",
      "a/test-utils.ts: Testdateien heißen <name>.test.ts(x), Testhilfen sind nicht erlaubt",
    ]);
  });

  it("reports files in a __tests__ folder", () => {
    const files = ["a/__tests__/match.ts"];
    expect(findMisplacedTestFiles(files, existing(files))).toHaveLength(1);
  });

  it("does not flag scripts that merely mention tests in their name", () => {
    const files = ["tools/src/check-test-files.ts"];
    expect(findMisplacedTestFiles(files, existing(files))).toEqual([]);
  });

  it("allows the listed exception", () => {
    const files = ["packages/app/src/test-setup.ts"];
    expect(findMisplacedTestFiles(files, existing(files))).toEqual([]);
  });
});
