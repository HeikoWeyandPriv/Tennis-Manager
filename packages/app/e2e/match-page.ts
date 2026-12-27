/** What the browser tests share: a fast clock, opening the match, collecting problems, the result. */
import { expect, type Page } from "@playwright/test";
import { finalScoreText } from "@tennis-manager/match-text";
import { playMatch } from "../src/match-display/test-match";

/**
 * Opens the build and returns the list of errors, which grows while the page is used. It also
 * holds violations of the Content Security Policy (ADR 0019).
 */
export async function openMatch(page: Page): Promise<readonly string[]> {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    // There is no icon; browsers ask for one anyway.
    if (message.type() === "error" && !message.location().url.endsWith("/favicon.ico")) {
      problems.push(message.text());
    }
  });
  await page.goto("/");
  await expect(page.locator("canvas")).toBeVisible();
  return problems;
}

/**
 * Replaces the clock of the page before it is opened: every picture counts as `frameTime`
 * milliseconds and the next one follows at once, so that a match takes only moments.
 */
export async function useFastClock(page: Page, frameTime: number): Promise<void> {
  await page.addInitScript((passed) => {
    let now = 0;
    window.requestAnimationFrame = (callback) =>
      window.setTimeout(() => {
        now += passed;
        callback(now);
      }, 0);
    window.cancelAnimationFrame = (id) => {
      window.clearTimeout(id);
    };
  }, frameTime);
}

/** Plays the match with the engine alone and returns its final score. */
function resultOfEngine(seed: number): string {
  const { state, matchWinningPlayer } = playMatch(seed).at(-1) ?? {};
  if (state === undefined || !matchWinningPlayer) {
    throw new Error("The match has no result.");
  }
  return finalScoreText(matchWinningPlayer, state.score);
}

/** Waits for the final score and compares it with the engine for the seed next to it. */
export async function expectResultOfEngine(page: Page, timeout: number): Promise<void> {
  const result = page.getByRole("region", { name: "Endstand" });
  await expect(result).toBeVisible({ timeout });
  const seed = /Seed (\d+)/.exec(await result.innerText())?.[1];
  expect(seed).toBeDefined();
  await expect(result).toContainText(resultOfEngine(Number(seed)));
}
