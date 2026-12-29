import { execFileSync } from "node:child_process";
import type { CodeState } from "./history.ts";

/** Reads the state of the repository the folder belongs to. */
export function readCodeState(folder: string): CodeState {
  const git = (...args: string[]): string =>
    execFileSync("git", args, {
      cwd: folder,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  try {
    const commit = git("rev-parse", "HEAD");
    // Results of earlier runs do not change what is measured.
    const changes = git(
      "status",
      "--porcelain",
      "--",
      ":/",
      ":(top,exclude)tools/mass-test-results",
    );
    return { commit, hasUncommittedChanges: changes !== "" };
  } catch {
    // Without git, e.g. in an unpacked archive, the run is still useful; the report says so.
    return null;
  }
}
