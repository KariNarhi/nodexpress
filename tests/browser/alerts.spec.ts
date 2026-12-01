/** @file Closing and fading alerts (public/js/main.js). */
import type { Page } from "@playwright/test";
import { expect, register, test } from "./fixtures.ts";

/**
 * Marks the page body when something is animated.
 *
 * @param page - Browser page, before navigating
 */
async function countAnimations(page: Page) {
  await page.addInitScript(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      document.body.dataset.animations = "yes";
      return animate.apply(this, args);
    };
  });
}

// A fake clock lets tests skip the five second wait. Registering is used to
// get a flash message
test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await countAnimations(page);
});

test("the close button fades an alert away", async ({ page }) => {
  await register(page);
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".alert")).toHaveCount(0);
  await expect(page.locator("body")).toHaveAttribute("data-animations", "yes");
});

test("a flash message fades after five seconds", async ({ page }) => {
  await register(page);
  await page.clock.runFor(3000);
  await expect(page.locator(".alert")).toBeVisible();
  await page.clock.runFor(2000);
  await expect(page.locator(".alert")).toHaveCount(0);
});

test("hovering keeps a flash message", async ({ page }) => {
  await register(page);
  await page.locator(".alert").hover();
  await page.clock.runFor(10_000);
  await expect(page.locator(".alert")).toBeVisible();

  // Move away from the alert, which restarts its countdown
  await page.mouse.move(0, 0);
  await page.clock.runFor(5000);
  await expect(page.locator(".alert")).toHaveCount(0);
});

test("validation errors stay until closed", async ({ page }) => {
  await page.goto("/users/register");
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.locator(".alert").first()).toBeVisible();
  await page.waitForLoadState();
  const alerts = page.locator(".alert");
  const count = await alerts.count();

  await page.clock.runFor(10_000);
  await expect(alerts).toHaveCount(count);
  await alerts.first().getByRole("button", { name: "Close" }).click();
  await expect(alerts).toHaveCount(count - 1);
});

test("reduced motion removes without animating", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await register(page);
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".alert")).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveAttribute("data-animations");
});
