import { expect, test } from "@playwright/test";
import { expectResultOfEngine, openMatch } from "./match-page";

test("the build draws with WebGL under its Content Security Policy", async ({ page }) => {
  const problems = await openMatch(page);
  const hasWebGl = await page
    .locator("canvas")
    // Asking for a second kind of context returns null, so this tells which one is in use.
    .evaluate((canvas: HTMLCanvasElement) => canvas.getContext("webgl2") !== null);
  expect(hasWebGl).toBe(true);
  await page.getByRole("button", { name: "Punkt für Punkt" }).click();
  await expect(page.getByRole("button", { name: "Nächster Punkt" })).toBeEnabled({
    timeout: 60_000,
  });
  await page.getByRole("button", { name: "Sofort zum Ergebnis" }).click();
  await expectResultOfEngine(page, 10_000);
  expect(problems).toEqual([]);
});
