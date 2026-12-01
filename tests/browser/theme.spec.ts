/** @file Stylesheets, fonts and narrow screens. */
import { addArticle, expect, openArticle, register, test } from "./fixtures.ts";

test("the theme and its fonts load", async ({ page }) => {
  await page.goto("/users/login");
  const body = page.locator("body");
  await expect(body).toHaveCSS("background-image", /linear-gradient/);
  await expect(body).toHaveCSS("font-family", /Poppins/);

  // Resolves with the font faces that matched and could be downloaded
  const loaded = await page.evaluate(async () => {
    const fonts = ["400 1rem Poppins", "600 1rem Poppins", "1rem 'Bebas Neue'"];
    const faces = await Promise.all(fonts.map((f) => document.fonts.load(f)));
    return faces.map((list) => list.length > 0);
  });
  expect(loaded).toEqual([true, true, true]);
});

test("no page scrolls sideways on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  /** Fails if the page is wider than the window. */
  const fits = async () => {
    await page.waitForLoadState();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow, page.url()).toBeLessThanOrEqual(0);
  };

  for (const url of ["/", "/users/login", "/users/register"]) {
    await page.goto(url);
    await fits();
  }

  await register(page);
  await fits();
  const title = await addArticle(page);
  await fits();
  await openArticle(page, title);
  await fits();
  await page.getByRole("link", { name: "Edit" }).click();
  await page.waitForURL(/\/articles\/edit\//);
  await fits();
});
