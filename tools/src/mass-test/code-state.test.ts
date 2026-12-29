import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readCodeState } from "./code-state.ts";

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "code-state-"));
});
afterEach(() => {
  rmSync(folder, { recursive: true });
});

function git(...args: string[]): string {
  const author = ["-c", "user.name=Test", "-c", "user.email=test@example.com"];
  return execFileSync("git", [...author, "-c", "commit.gpgsign=false", ...args], {
    cwd: folder,
    encoding: "utf8",
  }).trim();
}

describe("readCodeState", () => {
  it("names the commit and notices changes, except in the results of earlier runs", () => {
    git("init", "--quiet");
    writeFileSync(join(folder, "code.ts"), "1");
    git("add", ".");
    git("commit", "--quiet", "-m", "Test");
    const commit = git("rev-parse", "HEAD");
    const clean = { commit, hasUncommittedChanges: false };
    expect(readCodeState(folder)).toEqual(clean);

    const results = join(folder, "tools", "mass-test-results");
    mkdirSync(results, { recursive: true });
    writeFileSync(join(results, "run.json"), "{}");
    expect(readCodeState(results)).toEqual(clean);

    writeFileSync(join(folder, "code.ts"), "2");
    expect(readCodeState(results)).toEqual({ commit, hasUncommittedChanges: true });
  });

  it("is null without git", () => {
    expect(readCodeState(folder)).toBeNull();
  });
});
