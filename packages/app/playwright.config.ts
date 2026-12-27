import { defineConfig } from "@playwright/test";

const PORT = 4173;
const ADDRESS = `http://localhost:${String(PORT)}`;

/**
 * Browser test against the build (ADR 0008): `pnpm build && pnpm test:e2e`. It uses the
 * installed Chrome, so no browser has to be downloaded.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "*.e2e.ts",
  // A whole match takes a while without a graphics card.
  timeout: 120_000,
  use: {
    baseURL: ADDRESS,
    channel: "chrome",
    viewport: { width: 1280, height: 900 },
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `pnpm exec vite preview --port ${String(PORT)} --strictPort`,
    url: ADDRESS,
  },
});
