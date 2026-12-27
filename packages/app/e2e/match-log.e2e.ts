import { expect, test, type Page } from "@playwright/test";
import { openMatch } from "./match-page";

// Drawn without WebGL, which is slow without a graphics card (see `whole-match.e2e.ts`).
test.use({ launchOptions: { args: ["--disable-gpu", "--disable-3d-apis"] } });

const entries = (page: Page) => page.getByRole("list", { name: "Gespielte Punkte" });

/** Only the seed field changes the match, so the points below are known. */
async function chooseSeed(page: Page, seed: number): Promise<void> {
  await page.getByRole("textbox", { name: "Seed" }).fill(String(seed));
}

/** Every frame counts as 50 ms, without waiting, so that long points take only moments. */
async function useFastClock(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let now = 0;
    window.requestAnimationFrame = (callback) =>
      window.setTimeout(() => {
        now += 50;
        callback(now);
      }, 0);
    window.cancelAnimationFrame = (id) => {
      window.clearTimeout(id);
    };
  });
}

type Moment = {
  readonly entries: number;
  readonly lines: number;
  readonly scrollTop: number;
  /** Whether the line below the title of the latest point can be read completely. */
  readonly isLatestVisible: boolean;
};

/** Notes after every change of the list whether its latest line can be seen. */
async function recordChanges(page: Page): Promise<() => Promise<readonly Moment[]>> {
  const moments = await entries(page).evaluateHandle((list) => {
    const seen: Moment[] = [];
    new MutationObserver(() => {
      const lines = list.querySelectorAll("li:first-child > :last-child > *");
      const box = (lines[1] ?? lines[0])?.getBoundingClientRect();
      const visible = list.getBoundingClientRect();
      seen.push({
        entries: list.children.length,
        lines: lines.length,
        scrollTop: list.scrollTop,
        isLatestVisible:
          box !== undefined && box.top >= visible.top - 1 && box.bottom <= visible.bottom + 1,
      });
    }).observe(list, { childList: true, subtree: true, characterData: true });
    return seen;
  });
  return () => moments.jsonValue();
}

async function expectAllVisible(page: Page): Promise<void> {
  const shown = [
    page.locator("canvas"),
    page.getByRole("table", { name: "Spielstand" }),
    ...(await page.getByRole("button").all()),
    page.getByRole("region", { name: "Textprotokoll" }),
    page.getByRole("radio", { name: "Kurz" }),
    page.getByRole("radio", { name: "Voll" }),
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

test("no line of a point is wrapped in the short form", async ({ page }) => {
  await openMatch(page);
  await page.getByRole("button", { name: "Textprotokoll einblenden" }).click();
  // Matches with tiebreaks and three sets.
  for (const seed of [13, 15, 38]) {
    await chooseSeed(page, seed);
    await page.getByRole("button", { name: "Durchlaufen" }).click();
    await page.getByRole("button", { name: "Sofort zum Ergebnis" }).click();
    const heights = await entries(page)
      .locator("li > :last-child > *")
      .evaluateAll((lines) => lines.map((line) => line.getBoundingClientRect().height));
    expect(heights.length).toBeGreaterThan(100);
    expect(Math.max(...heights)).toBeLessThan(1.5 * Math.min(...heights));
    // The longest line there can be, whether or not the match has it.
    const longest = await entries(page)
      .locator("li > :last-child > *")
      .first()
      .evaluate((line) => {
        const text = line.textContent;
        line.textContent = "Punkt für B: Unerzwungener Fehler | Tiebreak 10:12";
        const { height } = line.getBoundingClientRect();
        line.textContent = text;
        return height;
      });
    expect(longest).toBeLessThan(1.5 * Math.min(...heights));
    await page.getByRole("button", { name: "Gleiches Match" }).click();
  }
});

test("the latest shot of a long rally is visible without scrolling", async ({ page }) => {
  // The first point of this match has 14 shots; changes with the balancing values.
  const LONG_RALLY_SEED = 9;
  await page.setViewportSize({ width: 1366, height: 650 });
  await useFastClock(page);
  await openMatch(page);
  await page.getByRole("button", { name: "Textprotokoll einblenden" }).click();
  await page.getByRole("radio", { name: "Voll" }).click();
  await chooseSeed(page, LONG_RALLY_SEED);
  const moments = await recordChanges(page);
  await page.getByRole("button", { name: "Punkt für Punkt" }).click();
  const next = page.getByRole("button", { name: "Nächster Punkt" });
  await expect(next).toBeEnabled({ timeout: 60_000 });
  await next.click();
  await expect(next).toBeEnabled({ timeout: 60_000 });

  const seen = await moments();
  expect(Math.max(...seen.map(({ lines }) => lines))).toBeGreaterThan(14);
  expect(seen.at(-1)?.entries).toBe(2);
  expect(
    seen.filter(({ isLatestVisible, scrollTop }) => !isLatestVisible || scrollTop > 0),
  ).toEqual([]);
});

test("the match log keeps the place of a reader, also within the running point", async ({
  page,
}) => {
  await useFastClock(page);
  await page.setViewportSize({ width: 1366, height: 650 });
  await openMatch(page);
  await page.getByRole("button", { name: "Textprotokoll einblenden" }).click();
  await page.getByRole("radio", { name: "Voll" }).click();
  await chooseSeed(page, 9);
  await page.getByRole("button", { name: "Punkt für Punkt" }).click();
  const list = entries(page);
  // The serve is the lowest line of the running point.
  const serve = list.getByRole("listitem").last().locator(".log-line").last();
  await expect
    .poll(() => list.locator(".log-line").count(), { intervals: [10], timeout: 60_000 })
    .toBeGreaterThan(8);
  await page.getByRole("button", { name: "Pause" }).click();
  await list.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  const lines = await list.locator(".log-line").count();
  const place = await serve.boundingBox();
  await page.getByRole("button", { name: "Weiter" }).click();
  const next = page.getByRole("button", { name: "Nächster Punkt" });
  await expect(next).toBeEnabled({ timeout: 60_000 });
  await next.click();
  await expect(next).toBeEnabled({ timeout: 60_000 });
  expect(await list.locator(".log-line").count()).toBeGreaterThan(lines);
  // The browser scrolls in whole pixels, so a rest of less than a line is fine.
  const moved = ((await serve.boundingBox())?.y ?? NaN) - (place?.y ?? NaN);
  expect(Math.abs(moved)).toBeLessThan(5);

  await list.evaluate((element) => {
    element.scrollTop = 0;
  });
  await next.click();
  await expect(next).toBeEnabled({ timeout: 60_000 });
  expect(await list.evaluate((element) => element.scrollTop)).toBe(0);
});
