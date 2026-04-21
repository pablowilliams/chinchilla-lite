import { test, expect } from "@playwright/test";

test.describe("Chinchilla Lite smoke", () => {
  test("loads main page with h1 and landmarks", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto("/");
    await expect(page).toHaveTitle(/Chinchilla Lite/);
    await expect(page.locator("h1")).toHaveText(/Hoffmann Scaling Laws in Your Browser/);
    await expect(page.locator("header[role='banner'], header.site-header")).toBeVisible();
    await expect(page.locator("main#main")).toBeVisible();
    await expect(page.locator("footer.site-footer")).toBeVisible();
    expect(errors.join("\n")).not.toMatch(/TypeError|ReferenceError/);
  });

  test("tabs are keyboard operable with APG pattern", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector("#panel-scatter svg.chart-svg");
    const scatter = page.locator("#tab-scatter");
    const contour = page.locator("#tab-contour");
    const residuals = page.locator("#tab-residuals");
    await scatter.focus();
    await expect(scatter).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowRight");
    await expect(contour).toBeFocused();
    await page.keyboard.press("End");
    await expect(residuals).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(residuals).toHaveAttribute("aria-selected", "true");
  });

  test("fit summary renders coefficient values", async ({ page }) => {
    await page.goto("/");
    const alpha = page.locator("#summary-alpha");
    await expect(alpha).toHaveText(/\d\.\d{3}/);
    const beta = page.locator("#summary-beta");
    await expect(beta).toHaveText(/\d\.\d{3}/);
  });

  test("budget slider updates KPIs and aria-valuetext", async ({ page }) => {
    await page.goto("/");
    await page.locator("#tab-slider").click();
    const slider = page.locator("#budget-input");
    await expect(slider).toBeVisible();
    const initial = await slider.getAttribute("aria-valuetext");
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    const after = await slider.getAttribute("aria-valuetext");
    expect(after).not.toBe(initial);
    await expect(page.locator("#kpi-params")).not.toHaveText("—");
    await expect(page.locator("#kpi-loss")).not.toHaveText("—");
  });

  test("IsoFLOP points are keyboard-focusable and labelled", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector("#panel-scatter svg.chart-svg .point");
    const firstPoint = page.locator("#panel-scatter .point").first();
    await expect(firstPoint).toHaveAttribute("aria-label", /Run \d+:/);
    await firstPoint.focus();
    await expect(firstPoint).toBeFocused();
  });

  test("results table caption exists and sort buttons exist", async ({ page }) => {
    await page.goto("/");
    await page.locator("#tab-table").click();
    await expect(page.locator("#panel-table caption")).toBeVisible();
    const sortButtons = page.locator("#panel-table .runs-table__sort");
    expect(await sortButtons.count()).toBeGreaterThan(3);
  });

  test("theme toggle flips data-theme attribute", async ({ page }) => {
    await page.goto("/");
    const html = page.locator("html");
    const initial = await html.getAttribute("data-theme");
    await page.locator("#theme-toggle").click();
    const after = await html.getAttribute("data-theme");
    expect(after).not.toBe(initial);
  });
});
