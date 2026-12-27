import { expect, test } from "@playwright/test";
import { expectResultOfEngine, openMatch, useFastClock } from "./match-page";

// Without a graphics card WebGL is slow; PixiJS then draws with the 2D canvas, which is fast
// enough for every picture of a match. WebGL is covered by `webgl.e2e.ts`.
test.use({ launchOptions: { args: ["--disable-gpu", "--disable-3d-apis"] } });

test("a fast-forwarded match ends with the result of the engine for the shown seed", async ({
  page,
}) => {
  // The most time that the match display accepts for one picture.
  await useFastClock(page, 100);
  const problems = await openMatch(page);
  await page.getByRole("button", { name: "Durchlaufen" }).click();
  const matchButton = page.getByRole("button", { name: "Match", exact: true });
  await matchButton.click();
  await expect(matchButton).toHaveAttribute("aria-pressed", "true");
  await expectResultOfEngine(page, 100_000);
  await expect(page.getByRole("columnheader", { name: "Satz 2" })).toBeVisible();
  expect(problems).toEqual([]);
});
