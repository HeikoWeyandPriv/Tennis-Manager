/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/**
 * Content Security Policy of the built application (ADR 0019): everything is loaded
 * from the bundle itself and no connection may be opened. Checked after the build by
 * `pnpm tool check-build-offline`.
 */
export const CONTENT_SECURITY_POLICY = "default-src 'self'; connect-src 'none'";

/**
 * Adds the policy only to the build. The dev server needs a WebSocket connection for
 * hot reloading, which `connect-src 'none'` would block.
 */
function contentSecurityPolicy(): Plugin {
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content: CONTENT_SECURITY_POLICY },
        injectTo: "head-prepend",
      },
    ],
  };
}

export default defineConfig({
  plugins: [react(), contentSecurityPolicy()],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
});
