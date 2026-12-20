// Checks the built application for network access (ADR 0019; Issue #129):
// the HTML and CSS reference nothing outside the bundle, and the HTML head carries
// exactly the Content Security Policy that forbids connections. Runs in CI after the
// build: `pnpm tool check-build-offline`.
//
// Limits (code conventions §6): the JavaScript bundle is not searched for "http" on
// purpose, because it contains harmless strings such as XML namespaces
// ("http://www.w3.org/2000/svg"). Network calls in JavaScript are blocked in the
// browser by the policy; ESLint only catches the direct use of network APIs in our
// own code. Plain links (`<a href>`, `<area href>`) load nothing and are allowed.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

/** Any absolute or protocol-relative URL (`https://`, `wss://`, `//host`). */
const EXTERNAL_URL = /^\s*(?:[a-z][a-z0-9+.-]*:)?\/\//i;
const HTML_COMMENT = /<!--[\s\S]*?-->/g;
const TAG = /<([a-z][\w-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
const ATTRIBUTE = /([^\s"'=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
const STYLE_BLOCK = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
const HEAD = /<head\b[^>]*>([\s\S]*?)<\/head>/i;
const CSS_URL = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi;
const CSS_STRING = /"([^"]*)"|'([^']*)'/g;

/** Attributes whose value is fetched by the browser. */
const URL_ATTRIBUTES: readonly string[] = [
  "src",
  "href",
  "srcset",
  "action",
  "formaction",
  "poster",
  "data",
  "manifest",
  "background",
];
/** Elements whose `href` is only a link and loads nothing. */
const LINK_ELEMENTS: readonly string[] = ["a", "area"];

/** The policy the build must contain, as a set of directives (ADR 0019). */
const REQUIRED_DIRECTIVES: readonly string[] = ["default-src 'self'", "connect-src 'none'"];

type Attributes = ReadonlyMap<string, string>;

function decodeEntities(value: string): string {
  return value
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&#x2f;|&#47;/gi, "/")
    .replace(/&amp;/g, "&");
}

function firstGroup(match: readonly (string | undefined)[]): string {
  return match.slice(1).find((group) => group !== undefined) ?? "";
}

function parseTags(html: string): { name: string; attributes: Attributes }[] {
  return [...html.replace(HTML_COMMENT, "").matchAll(TAG)].map((tag) => ({
    name: (tag[1] ?? "").toLowerCase(),
    attributes: new Map(
      [...(tag[2] ?? "").matchAll(ATTRIBUTE)].map((attribute): [string, string] => [
        (attribute[1] ?? "").toLowerCase(),
        decodeEntities(firstGroup(attribute.slice(1))),
      ]),
    ),
  }));
}

function urlsOfAttribute(name: string, value: string): string[] {
  // Only srcset holds a comma-separated list ("a.png 1x, b.png 2x").
  const candidates = name === "srcset" ? value.split(",") : [value];
  return candidates.map((candidate) => candidate.trim()).filter((url) => EXTERNAL_URL.test(url));
}

/** URLs in CSS (`url(...)`, `@import "..."`, `image-set("...")`) that point outside the bundle. */
export function findExternalCssReferences(css: string): string[] {
  const urls = [...css.matchAll(CSS_URL)].map((match) => firstGroup(match).trim());
  const strings = [...css.replace(CSS_URL, "").matchAll(CSS_STRING)].map((match) =>
    firstGroup(match).trim(),
  );
  return [...urls, ...strings].filter((value) => EXTERNAL_URL.test(value));
}

/**
 * References in HTML that make the browser load something from outside the bundle:
 * URL attributes (quoted or not), `meta http-equiv="refresh"`, `style` attributes and
 * inline `<style>` blocks. Links (`<a href>`, `<area href>`) are not references.
 */
export function findExternalHtmlReferences(html: string): string[] {
  const references: string[] = [];
  for (const { name, attributes } of parseTags(html)) {
    for (const [attribute, value] of attributes) {
      if (attribute === "style") {
        references.push(...findExternalCssReferences(value));
      } else if (
        URL_ATTRIBUTES.includes(attribute) &&
        !(attribute === "href" && LINK_ELEMENTS.includes(name))
      ) {
        references.push(...urlsOfAttribute(attribute, value));
      }
    }
    if (name === "meta" && attributes.get("http-equiv")?.toLowerCase() === "refresh") {
      const target = /url\s*=\s*(.+)$/i.exec(attributes.get("content") ?? "")?.[1] ?? "";
      references.push(...urlsOfAttribute("content", target.replace(/^["']|["']$/g, "")));
    }
  }
  for (const block of html.replace(HTML_COMMENT, "").matchAll(STYLE_BLOCK)) {
    references.push(...findExternalCssReferences(block[1] ?? ""));
  }
  return references;
}

/**
 * Whether the `<head>` holds exactly one Content Security Policy, and it consists of
 * exactly `default-src 'self'` and `connect-src 'none'`. Any further directive, a
 * second policy, or a policy only in a comment or in the body is rejected: widening
 * the policy needs a deliberate change here (ADR 0019).
 */
export function hasOfflinePolicy(html: string): boolean {
  const head = HEAD.exec(html.replace(HTML_COMMENT, ""))?.[1];
  if (head === undefined) {
    return false;
  }
  const policies = parseTags(head).filter(
    ({ name, attributes }) =>
      name === "meta" && attributes.get("http-equiv")?.toLowerCase() === "content-security-policy",
  );
  if (policies.length !== 1) {
    return false;
  }
  const directives = (policies[0]?.attributes.get("content") ?? "")
    .split(";")
    .map((directive) => directive.trim().replace(/\s+/g, " "))
    .filter((directive) => directive !== "");
  return (
    directives.length === REQUIRED_DIRECTIVES.length &&
    REQUIRED_DIRECTIVES.every((directive) => directives.includes(directive))
  );
}

/** Build output of the app, resolved from this file's location (`tools/src/`). */
const APP_DIST = resolve(import.meta.dirname, "..", "..", "packages", "app", "dist");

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
      "index.html: im <head> fehlt genau eine Content-Security-Policy „default-src 'self'; connect-src 'none'“",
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
