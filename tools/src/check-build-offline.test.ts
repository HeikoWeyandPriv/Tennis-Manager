import { describe, expect, it } from "vitest";
import {
  findExternalCssReferences,
  findExternalHtmlReferences,
  hasOfflinePolicy,
} from "./check-build-offline.ts";

const POLICY =
  '<meta http-equiv="Content-Security-Policy" content="default-src &#39;self&#39;; connect-src &#39;none&#39;">';
const page = (head: string, body = ""): string =>
  `<!doctype html><html><head>${head}</head><body>${body}</body></html>`;

describe("findExternalHtmlReferences", () => {
  it("accepts references inside the bundle", () => {
    const html = '<script type="module" src="/assets/index.js"></script><link href="./a.css">';
    expect(findExternalHtmlReferences(html)).toEqual([]);
  });

  it("reports scripts, stylesheets and images from outside", () => {
    const html = [
      '<script src="https://cdn.example/react.js"></script>',
      "<link rel='stylesheet' href='//fonts.example/font.css'>",
      '<img srcset="/a.png 1x, http://img.example/b.png 2x">',
    ].join("");
    expect(findExternalHtmlReferences(html)).toEqual([
      "https://cdn.example/react.js",
      "//fonts.example/font.css",
      "http://img.example/b.png 2x",
    ]);
  });

  it("reports unquoted attributes and upper-case markup", () => {
    const html =
      "<link rel=preconnect href=https://fonts.example><SCRIPT SRC=https://cdn.example/x.js></SCRIPT>";
    expect(findExternalHtmlReferences(html)).toEqual([
      "https://fonts.example",
      "https://cdn.example/x.js",
    ]);
  });

  it("reports urls in inline styles, style attributes and meta refresh", () => {
    const html = [
      "<style>body{background:url(https://img.example/a.png)} @import 'https://fonts.example/b.css';</style>",
      '<div style="background: url(&quot;//img.example/c.png&quot;)"></div>',
      '<meta http-equiv="refresh" content="0; url=https://elsewhere.example/">',
    ].join("");
    expect(findExternalHtmlReferences(html)).toEqual([
      "//img.example/c.png",
      "https://elsewhere.example/",
      "https://img.example/a.png",
      "https://fonts.example/b.css",
    ]);
  });

  it("reports other protocols such as wss://", () => {
    expect(findExternalHtmlReferences('<script src="wss://socket.example/x"></script>')).toEqual([
      "wss://socket.example/x",
    ]);
  });

  it("ignores links, XML namespaces, commas in plain urls and commented-out markup", () => {
    const html = [
      '<a href="https://example.com/">Website</a>',
      '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
      '<link href="/search?q=a,//b">',
      '<!-- <script src="https://cdn.example/old.js"></script> -->',
    ].join("");
    expect(findExternalHtmlReferences(html)).toEqual([]);
  });
});

describe("findExternalCssReferences", () => {
  it("accepts local urls and data urls", () => {
    expect(
      findExternalCssReferences(
        'a { background: url("/img/x.png"), url(data:image/png;base64,AA); }',
      ),
    ).toEqual([]);
  });

  it("reports external url(), @import and image-set()", () => {
    const css =
      '@import "https://fonts.example/a.css"; b { src: url(//fonts.example/b.woff2); background: image-set("https://img.example/c.png" 1x); }';
    expect(findExternalCssReferences(css)).toEqual([
      "//fonts.example/b.woff2",
      "https://fonts.example/a.css",
      "https://img.example/c.png",
    ]);
  });
});

describe("hasOfflinePolicy", () => {
  it("accepts the policy written by the build", () => {
    expect(hasOfflinePolicy(page(POLICY))).toBe(true);
  });

  it("rejects a missing policy", () => {
    expect(hasOfflinePolicy(page("<title>x</title>"))).toBe(false);
  });

  it("rejects a policy that allows connections", () => {
    expect(
      hasOfflinePolicy(
        page('<meta http-equiv="Content-Security-Policy" content="default-src \'self\'">'),
      ),
    ).toBe(false);
  });

  it("rejects a policy that allows other origins", () => {
    const meta =
      '<meta http-equiv="Content-Security-Policy" content="default-src *; connect-src \'none\'">';
    expect(hasOfflinePolicy(page(meta))).toBe(false);
  });

  it("rejects additional, widening directives", () => {
    const meta =
      "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; connect-src 'none'; img-src *; script-src https:\">";
    expect(hasOfflinePolicy(page(meta))).toBe(false);
  });

  it("rejects a second policy", () => {
    const open = '<meta http-equiv="Content-Security-Policy" content="default-src *">';
    expect(hasOfflinePolicy(page(POLICY + open))).toBe(false);
  });

  it("rejects a policy that is only in a comment or in the body", () => {
    expect(hasOfflinePolicy(page(`<!-- ${POLICY} -->`))).toBe(false);
    expect(hasOfflinePolicy(page("", POLICY))).toBe(false);
  });
});
