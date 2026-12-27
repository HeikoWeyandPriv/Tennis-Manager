import { expect, test, type Page } from "@playwright/test";
import { openMatch } from "./match-page";

// Drawn without WebGL, which is slow without a graphics card (see `whole-match.e2e.ts`).
test.use({ launchOptions: { args: ["--disable-gpu", "--disable-3d-apis"] } });

const entries = (page: Page) => page.getByRole("list", { name: "Gespielte Punkte" });

async function expectAllVisible(page: Page): Promise<void> {
  const shown = [
    page.locator("canvas"),
    page.getByRole("table", { name: "Spielstand" }),
    ...(await page.getByRole("button").all()),
    page.getByRole("region", { name: "Textprotokoll" }),
  ];
  for (const element of shown) {
    await expect(element).toBeInViewport({ ratio: 1 });
  }
  // Long lines are wrapped, so there is nothing to scroll sideways.
  const hidden = await entries(page).evaluate((list) => list.scrollWidth - list.clientWidth);
  expect(hidden).toBe(0);
}

for (const viewport of [
  { width: 1280, height: 900 },
  { width: 1536, height: 730 },
]) {
  test(`everything stays visible next to the match log at ${String(viewport.width)} x ${String(viewport.height)}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const problems = await openMatch(page);
    await page.getByRole("button", { name: "Textprotokoll einblenden" }).click();
    await expectAllVisible(page);
    await page.getByRole("button", { name: "Punkt für Punkt" }).click();
    await expectAllVisible(page);
    await page.getByRole("button", { name: "Sofort zum Ergebnis" }).click();
    await expectAllVisible(page);
    expect(problems).toEqual([]);
  });
}

test("the button of the match log takes no height from the colors of the trail", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await openMatch(page);
  await page.getByRole("button", { name: "Punkt für Punkt" }).click();
  await expect(page.getByRole("region", { name: "Farben der Ballspur" })).toBeInViewport({
    ratio: 1,
  });
  // The button stays on the line of the title and inside the column.
  const [title, button, score] = await Promise.all(
    [
      page.getByRole("heading", { name: "Tennis Manager" }),
      page.getByRole("button", { name: "Textprotokoll einblenden" }),
      page.getByRole("table", { name: "Spielstand" }),
    ].map((element) => element.boundingBox()),
  );
  const right = (box: typeof title): number => (box?.x ?? NaN) + (box?.width ?? NaN);
  expect(button?.x).toBeGreaterThan(right(title));
  expect(right(button)).toBeLessThanOrEqual(right(score) + 1);
});

test("the match log shows the latest point, but keeps the place of a reader", async ({ page }) => {
  await openMatch(page);
  await page.getByRole("button", { name: "Textprotokoll einblenden" }).click();
  await page.getByRole("button", { name: "Durchlaufen" }).click();
  await page.getByRole("button", { name: "Match", exact: true }).click();
  const list = entries(page);
  const items = list.getByRole("listitem");
  const scrollTop = () => list.evaluate((element) => element.scrollTop);
  await expect.poll(() => items.count(), { timeout: 60_000 }).toBeGreaterThanOrEqual(4);
  expect(await scrollTop()).toBe(0);
  await expect(items.first()).toBeInViewport();

  await list.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  const firstPoint = items.last();
  const place = await firstPoint.boundingBox();
  const count = await items.count();
  await expect.poll(() => items.count(), { timeout: 60_000 }).toBeGreaterThan(count);
  // The browser scrolls in whole pixels, so a rest of less than a line is fine.
  const moved = ((await firstPoint.boundingBox())?.y ?? NaN) - (place?.y ?? NaN);
  expect(Math.abs(moved)).toBeLessThan(5);
});
