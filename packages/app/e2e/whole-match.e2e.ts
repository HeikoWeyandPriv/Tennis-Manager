import { expect, test } from "@playwright/test";
import { expectResultOfEngine, openMatch } from "./match-page";

// Without a graphics card WebGL is slow; PixiJS then draws with the 2D canvas, which is fast
// enough for every picture of a match. WebGL is covered by `webgl.e2e.ts`.
test.use({ launchOptions: { args: ["--disable-gpu", "--disable-3d-apis"] } });

test("a fast-forwarded match ends with the result of the engine for the shown seed", async ({
  page,
}) => {
  // A fast clock: every frame counts as 100 ms, the most the match display accepts at once.
  await page.addInitScript(() => {
    let now = 0;
    window.requestAnimationFrame = (callback) =>
      window.setTimeout(() => {
        now += 100;
        callback(now);
      }, 0);
    window.cancelAnimationFrame = (id) => {
      window.clearTimeout(id);
    };
  });
  const problems = await openMatch(page);
  await page.getByRole("button", { name: "Durchlaufen" }).click();
  const matchButton = page.getByRole("button", { name: "Match", exact: true });
  await matchButton.click();
  await expect(matchButton).toHaveAttribute("aria-pressed", "true");
  await expectResultOfEngine(page, 100_000);
  await expect(page.getByRole("columnheader", { name: "Satz 2" })).toBeVisible();
  expect(problems).toEqual([]);
});
