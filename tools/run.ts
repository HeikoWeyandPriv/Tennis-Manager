// Entry point for helper scripts: `pnpm tool <name> [arguments]`
// Runs `tools/src/<name>.ts`. A script exports `main(args)`.
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const [name, ...args] = process.argv.slice(2);

if (name === undefined || !/^[a-z0-9-]+$/.test(name)) {
  console.error("Aufruf: pnpm tool <skriptname> [Argumente]  (Skripte liegen in tools/src/)");
  process.exit(1);
}

const scriptPath = resolve(import.meta.dirname, "src", `${name}.ts`);
const script = (await import(pathToFileURL(scriptPath).href)) as {
  main?: (args: string[]) => void | Promise<void>;
};

if (typeof script.main !== "function") {
  console.error(`tools/src/${name}.ts exportiert keine Funktion main(args).`);
  process.exit(1);
}

await script.main(args);
