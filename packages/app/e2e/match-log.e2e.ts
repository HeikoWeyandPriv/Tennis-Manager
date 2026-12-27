import { expect, test, type Page } from "@playwright/test";
import { openMatch, useFastClock } from "./match-page";

// Drawn without WebGL, which is slow without a graphics card (see `whole-match.e2e.ts`).
test.use({ launchOptions: { args: ["--disable-gpu", "--disable-3d-apis"] } });

/** Milliseconds of the match in every picture; short enough to see every shot being hit. */
const FRAME_TIME = 50;
/** The first point of this match has 14 shots; changes with the balancing values. */
const LONG_RALLY_SEED = 137;

const entries = (page: Page) => page.getByRole("list", { name: "Gespielte Punkte" });

/** Only the seed field changes the match, so the points below are known. */
async function chooseSeed(page: Page, seed: number): Promise<void> {
  await page.getByRole("textbox", { name: "Seed" }).fill(String(seed));
}

type Moment = {
  readonly entries: number;
  readonly lines: number;
  readonly scrollTop: number;
  /** Whether the latest shot, or then the last line of the point, can be read completely. */
  readonly isLatestVisible: boolean;
};

/** Notes after every change of the list whether its latest line can be seen. */
async function recordChanges(page: Page): Promise<() => Promise<readonly Moment[]>> {
  const moments = await entries(page).evaluateHandle((list) => {
    const seen: Moment[] = [];
    new MutationObserver(() => {
      const lines = [...list.querySelectorAll("li:first-child > :last-child > *")];
      // Found by its text and not by its place, which is what is tested here.
      const age = ({ textContent }: Element): number => {
        if (textContent.startsWith("Punkt für")) {
          return Infinity;
        }
        const shotNumber = /^ ?(\d+) /.exec(textContent)?.[1];
        const serveNumber = /(\d)\. Aufschlag/.exec(textContent)?.[1];
        return shotNumber === undefined ? Number(serveNumber ?? 0) / 10 : Number(shotNumber);
      };
      const latest = lines.reduce<Element | undefined>(
        (found, line) => (found === undefined || age(line) > age(found) ? line : found),
        undefined,
      );
      const box = latest?.getBoundingClientRect();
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
  for (const seed of [9, 12, 19]) {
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
  await page.setViewportSize({ width: 1366, height: 650 });
  await useFastClock(page, FRAME_TIME);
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

// Near the top the title of the running point is still visible, further down it is not.
for (const { name, distance } of [
  { name: "just below the top", distance: 8 },
  { name: "within the running point", distance: 60 },
  { name: "at the end", distance: Infinity },
]) {
  test(`the match log keeps the place of a reader ${name}`, async ({ page }) => {
    await useFastClock(page, FRAME_TIME);
    await page.setViewportSize({ width: 1366, height: 650 });
    await openMatch(page);
    await page.getByRole("button", { name: "Textprotokoll einblenden" }).click();
    await page.getByRole("radio", { name: "Voll" }).click();
    await chooseSeed(page, LONG_RALLY_SEED);
    await page.getByRole("button", { name: "Punkt für Punkt" }).click();
    const list = entries(page);
    await expect
      .poll(() => list.locator(".log-line").count(), { intervals: [10], timeout: 60_000 })
      .toBeGreaterThan(8);
    await page.getByRole("button", { name: "Pause" }).click();
    // The serve is the lowest line of the first point. Its place is noted after every change.
    const places = await list.evaluateHandle((element, scrollTop) => {
      element.scrollTop = Math.min(scrollTop, element.scrollHeight);
      const placeOfServe = (): number =>
        element.querySelector("li:last-child .log-line:last-child")?.getBoundingClientRect().top ??
        NaN;
      const seen = [placeOfServe()];
      new MutationObserver(() => {
        seen.push(placeOfServe());
      }).observe(element, { childList: true, subtree: true, characterData: true });
      return seen;
    }, distance);
    await page.getByRole("button", { name: "Weiter" }).click();
    const next = page.getByRole("button", { name: "Nächster Punkt" });
    await expect(next).toBeEnabled({ timeout: 60_000 });
    await next.click();
    await expect(next).toBeEnabled({ timeout: 60_000 });
    const seen = await places.jsonValue();
    expect(seen.length).toBeGreaterThan(10);
    // The browser scrolls in whole pixels, so a rest of less than a line is fine.
    expect(Math.max(...seen) - Math.min(...seen)).toBeLessThan(5);

    await list.evaluate((element) => {
      element.scrollTop = 0;
    });
    await next.click();
    await expect(next).toBeEnabled({ timeout: 60_000 });
    expect(await list.evaluate((element) => element.scrollTop)).toBe(0);
  });
}

test("the match log keeps the place of a reader when the detail changes", async ({ page }) => {
  await openMatch(page);
  await page.getByRole("button", { name: "Textprotokoll einblenden" }).click();
  await chooseSeed(page, LONG_RALLY_SEED);
  await page.getByRole("button", { name: "Durchlaufen" }).click();
  await page.getByRole("button", { name: "Sofort zum Ergebnis" }).click();
  const title = entries(page).getByRole("listitem").nth(40).locator(":scope > :last-child > *");
  await title.first().evaluate((line) => {
    line.scrollIntoView({ block: "start" });
  });
  const place = (await title.first().boundingBox())?.y ?? NaN;
  for (const name of ["Voll", "Kurz"]) {
    await page.getByRole("radio", { name }).click();
    const moved = ((await title.first().boundingBox())?.y ?? NaN) - place;
    expect(Math.abs(moved)).toBeLessThan(5);
  }
});
