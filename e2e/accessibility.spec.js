import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function waitForPanels(page) {
  await page.waitForSelector("#panel-scatter svg.chart-svg");
  await page.waitForSelector("#summary-alpha:not(:empty)");
}

test("no serious or critical axe violations on initial load, dark theme", async ({ page }) => {
  await page.goto("/");
  await waitForPanels(page);
  await page.waitForTimeout(300);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  if (serious.length > 0) console.log("Axe (dark)", JSON.stringify(serious, null, 2));
  expect(serious).toEqual([]);
});

test("no serious or critical axe violations in light theme", async ({ page }) => {
  await page.goto("/");
  await waitForPanels(page);
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
  await page.waitForTimeout(300);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  if (serious.length > 0) console.log("Axe (light)", JSON.stringify(serious, null, 2));
  expect(serious).toEqual([]);
});

test("contour panel passes axe with canvas aria-label and mirror table", async ({ page }) => {
  await page.goto("/");
  await waitForPanels(page);
  await page.locator("#tab-contour").click();
  await page.waitForTimeout(300);
  const canvas = page.locator("#contour-canvas");
  await expect(canvas).toHaveAttribute("aria-label", /Predicted loss surface/);
  const results = await new AxeBuilder({ page })
    .include("#panel-contour")
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  if (serious.length > 0) console.log("Axe (contour)", JSON.stringify(serious, null, 2));
  expect(serious).toEqual([]);
});

test("slider panel passes axe and slider has aria-valuetext", async ({ page }) => {
  await page.goto("/");
  await waitForPanels(page);
  await page.locator("#tab-slider").click();
  await page.waitForTimeout(200);
  const slider = page.locator("#budget-input");
  await expect(slider).toHaveAttribute("aria-valuetext", /log10 FLOPs/);
  const results = await new AxeBuilder({ page })
    .include("#panel-slider")
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  if (serious.length > 0) console.log("Axe (slider)", JSON.stringify(serious, null, 2));
  expect(serious).toEqual([]);
});

test("results table panel passes axe with caption and sortable headers", async ({ page }) => {
  await page.goto("/");
  await waitForPanels(page);
  await page.locator("#tab-table").click();
  await page.waitForTimeout(200);
  const caption = page.locator("#panel-table table caption");
  await expect(caption).toBeVisible();
  const results = await new AxeBuilder({ page })
    .include("#panel-table")
    .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
    .analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  if (serious.length > 0) console.log("Axe (table)", JSON.stringify(serious, null, 2));
  expect(serious).toEqual([]);
});
