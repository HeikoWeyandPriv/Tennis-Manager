import { describe, expect, it } from "vitest";
import {
  findExternalCssReferences,
  findExternalHtmlReferences,
  hasOfflinePolicy,
} from "./check-build-offline.ts";

const POLICY =
  '<meta http-equiv="Content-Security-Policy" content="default-src &#39;self&#39;; connect-src &#39;none&#39;">';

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

  it("ignores URLs that are only text, like XML namespaces", () => {
    expect(findExternalHtmlReferences('<svg xmlns="http://www.w3.org/2000/svg"></svg>')).toEqual(
      [],
    );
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

  it("reports external url() and @import", () => {
    const css = '@import "https://fonts.example/a.css"; b { src: url(//fonts.example/b.woff2); }';
    expect(findExternalCssReferences(css)).toEqual([
      "https://fonts.example/a.css",
      "//fonts.example/b.woff2",
    ]);
  });
});

describe("hasOfflinePolicy", () => {
  it("accepts the policy written by the build", () => {
    expect(hasOfflinePolicy(`<head>${POLICY}</head>`)).toBe(true);
  });

  it("rejects a missing policy", () => {
    expect(hasOfflinePolicy("<head><title>x</title></head>")).toBe(false);
  });

  it("rejects a policy that allows connections", () => {
    const html = '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'">';
    expect(hasOfflinePolicy(html)).toBe(false);
  });

  it("rejects a policy that allows other origins", () => {
    const html =
      '<meta http-equiv="Content-Security-Policy" content="default-src *; connect-src \'none\'">';
    expect(hasOfflinePolicy(html)).toBe(false);
  });
});
