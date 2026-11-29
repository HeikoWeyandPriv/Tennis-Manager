// Einstiegspunkt für Hilfsskripte: `pnpm tool <name> [Argumente]`
// Führt `tools/src/<name>.ts` aus. Ein Skript exportiert `main(args)`.
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const [name, ...args] = process.argv.slice(2);

if (name === undefined || !/^[a-z0-9-]+$/.test(name)) {
  console.error("Aufruf: pnpm tool <skriptname> [Argumente]  (Skripte liegen in tools/src/)");
  process.exit(1);
}

const datei = resolve(import.meta.dirname, "src", `${name}.ts`);
const skript = (await import(pathToFileURL(datei).href)) as {
  main?: (args: string[]) => void | Promise<void>;
};

if (typeof skript.main !== "function") {
  console.error(`tools/src/${name}.ts exportiert keine Funktion main(args).`);
  process.exit(1);
}

await skript.main(args);
