/**
 * Puts the built game and the measuring script into both shells (issue #191).
 * Run after `pnpm build`: `node experiments/windows/prepare.mjs`.
 */
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const HERE = import.meta.dirname;
const BUILD = join(HERE, "../../packages/app/dist");

for (const shell of ["electron", "tauri"]) {
  const target = join(HERE, shell, "dist");
  rmSync(target, { recursive: true, force: true });
  cpSync(BUILD, target, { recursive: true });
}

// A sandboxed preload script cannot load other files, so it becomes one file.
const call = `
/* global process */
globalThis.measure(
  "Electron",
  Number(process.argv.find((arg) => arg.startsWith("--started-at="))?.split("=")[1]),
);
`;
writeFileSync(
  join(HERE, "electron/preload.cjs"),
  readFileSync(join(HERE, "measure.js"), "utf8") + call,
);
