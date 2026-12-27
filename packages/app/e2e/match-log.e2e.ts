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
  readonly scrollTop: number;
  /** Pixels of the latest line below the visible part of the list. */
  readonly hidden: number;
};

/** Notes the place of the latest line after every change of the list. */
async function recordScrolling(page: Page): Promise<() => Promise<readonly Moment[]>> {
  const moments = await entries(page).evaluateHandle((list) => {
    const seen: Moment[] = [];
    new MutationObserver(() => {
      const line = list.querySelector("li:first-child > :last-child > :last-child");
      const bottom = line?.getBoundingClientRect().bottom ?? 0;
      seen.push({
        entries: list.children.length,
        scrollTop: list.scrollTop,
        hidden: bottom - list.getBoundingClientRect().bottom,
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

test("the match log follows a long rally and starts the next point at the top", async ({
  page,
}) => {
  // The first point of this match has 14 shots; changes with the balancing values.
  const LONG_RALLY_SEED = 9;
  await page.setViewportSize({ width: 1366, height: 650 });
  await useFastClock(page);
  await openMatch(page);
  await page.getByRole("button", { name: "Textprotokoll einblenden" }).click();
  await page.getByRole("radio", { name: "Voll" }).click();
  await chooseSeed(page, LONG_RALLY_SEED);
  const moments = await recordScrolling(page);
  await page.getByRole("button", { name: "Punkt für Punkt" }).click();
  const next = page.getByRole("button", { name: "Nächster Punkt" });
  await expect(next).toBeEnabled({ timeout: 60_000 });
  const firstPoint = await moments();
  expect(Math.max(...firstPoint.map(({ hidden }) => hidden))).toBeLessThanOrEqual(2);
  expect(firstPoint.at(-1)?.scrollTop).toBeGreaterThan(100);

  await next.click();
  await expect(next).toBeEnabled({ timeout: 60_000 });
  const secondPoint = (await moments()).slice(firstPoint.length);
  expect(secondPoint[0]).toMatchObject({ entries: 2, scrollTop: 0 });
  expect(Math.max(...secondPoint.map(({ hidden }) => hidden))).toBeLessThanOrEqual(2);
});

test("the match log keeps the place of a reader until he comes back", async ({ page }) => {
  await useFastClock(page);
  await openMatch(page);
  await page.getByRole("button", { name: "Textprotokoll einblenden" }).click();
  await page.getByRole("radio", { name: "Voll" }).click();
  await chooseSeed(page, 9);
  await page.getByRole("button", { name: "Punkt für Punkt" }).click();
  const next = page.getByRole("button", { name: "Nächster Punkt" });
  const playPoint = async (): Promise<void> => {
    await next.click();
    await expect(next).toBeEnabled({ timeout: 60_000 });
  };
  await expect(next).toBeEnabled({ timeout: 60_000 });
  for (let point = 0; point < 4; point += 1) {
    await playPoint();
  }
  const list = entries(page);
  const items = list.getByRole("listitem");
  await list.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  const firstPoint = items.last();
  const place = await firstPoint.boundingBox();
  await playPoint();
  // The browser scrolls in whole pixels, so a rest of less than a line is fine.
  const moved = ((await firstPoint.boundingBox())?.y ?? NaN) - (place?.y ?? NaN);
  expect(Math.abs(moved)).toBeLessThan(5);

  await list.evaluate((element) => {
    element.scrollTop = 0;
  });
  await playPoint();
  await expect(items.first().locator(".log-line").last()).toBeInViewport({ ratio: 1 });
});
