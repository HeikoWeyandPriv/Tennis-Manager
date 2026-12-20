// Checks the built application for network access (ADR 0019; Issue #129):
// the HTML and CSS reference nothing outside the bundle, and the HTML carries a
// Content Security Policy that forbids connections. Runs in CI after the build:
// `pnpm tool check-build-offline`.
//
// The JavaScript bundle is not searched for "http" on purpose: it contains harmless
// strings such as XML namespaces ("http://www.w3.org/2000/svg"). Network calls in
// our own code are caught by ESLint, and the policy blocks them in the browser.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const EXTERNAL_URL = /^\s*(?:https?:)?\/\//i;
const HTML_URL_ATTRIBUTE =
  /\b(?:src|href|srcset|action|poster|data)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const CSS_URL = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)|@import\s+(?:"([^"]*)"|'([^']*)')/gi;
const CSP_META = /<meta\s[^>]*http-equiv\s*=\s*["']Content-Security-Policy["'][^>]*>/i;
const CONTENT_ATTRIBUTE = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i;

function decodeEntities(value: string): string {
  return value
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
}

function firstGroup(match: RegExpMatchArray): string {
  return match.slice(1).find((group) => group !== undefined) ?? "";
}

/** URLs in HTML attributes that point outside the bundle. */
export function findExternalHtmlReferences(html: string): string[] {
  return [...html.matchAll(HTML_URL_ATTRIBUTE)]
    .map((match) => decodeEntities(firstGroup(match)))
    .flatMap((value) => value.split(",").map((part) => part.trim()))
    .filter((value) => EXTERNAL_URL.test(value));
}

/** URLs in CSS (`url(...)`, `@import`) that point outside the bundle. */
export function findExternalCssReferences(css: string): string[] {
  return [...css.matchAll(CSS_URL)]
    .map((match) => firstGroup(match).trim())
    .filter((value) => EXTERNAL_URL.test(value));
}

/**
 * Whether the HTML has a Content Security Policy that only allows the bundle itself
 * (`default-src 'self'`) and forbids every connection (`connect-src 'none'`).
 */
export function hasOfflinePolicy(html: string): boolean {
  const meta = CSP_META.exec(html);
  if (meta === null) {
    return false;
  }
  const content = CONTENT_ATTRIBUTE.exec(meta[0]);
  if (content === null) {
    return false;
  }
  const directives = decodeEntities(firstGroup(content))
    .split(";")
    .map((directive) => directive.trim().replace(/\s+/g, " "));
  return directives.includes("default-src 'self'") && directives.includes("connect-src 'none'");
}

/** Build output of the app, resolved from this file's location (`tools/src/`). */
export const APP_DIST = resolve(import.meta.dirname, "..", "..", "packages", "app", "dist");

export function main(args: string[]): void {
  if (args.length > 0) {
    console.error("Aufruf: pnpm tool check-build-offline  (ohne Argumente, nach pnpm build)");
    process.exitCode = 1;
    return;
  }
  const indexPath = join(APP_DIST, "index.html");
  if (!existsSync(indexPath)) {
    console.error("Kein Build gefunden: zuerst pnpm build ausführen.");
    process.exitCode = 1;
    return;
  }
  const html = readFileSync(indexPath, "utf8");
  const problems: string[] = findExternalHtmlReferences(html).map(
    (url) => `index.html: externer Verweis ${url}`,
  );
  if (!hasOfflinePolicy(html)) {
    problems.push(
      "index.html: Content-Security-Policy mit default-src 'self' und connect-src 'none' fehlt",
    );
  }
  const cssFiles = readdirSync(APP_DIST, { recursive: true, withFileTypes: true }).filter(
    (entry) => entry.isFile() && entry.name.endsWith(".css"),
  );
  for (const entry of cssFiles) {
    const css = readFileSync(join(entry.parentPath, entry.name), "utf8");
    for (const url of findExternalCssReferences(css)) {
      problems.push(`${entry.name}: externer Verweis ${url}`);
    }
  }
  if (problems.length > 0) {
    console.error("Build lädt Ressourcen von außen oder erlaubt Verbindungen (ADR 0019):");
    for (const problem of problems) {
      console.error(`  ${problem}`);
    }
    process.exitCode = 1;
    return;
  }
  console.log(
    `Build geprüft: keine externen Verweise, CSP vorhanden (${String(cssFiles.length)} CSS-Dateien).`,
  );
}
