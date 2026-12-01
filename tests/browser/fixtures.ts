/** @file Shared setup and page actions for the browser tests. */
import { randomBytes } from "node:crypto";
import { expect, test as base, type Page } from "@playwright/test";

/**
 * Playwright's `test`, extended to fail on console errors, page errors and CSP
 * violations. A test that provokes an error empties `errors` after checking it.
 */
export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ context }, use) => {
      const errors: string[] = [];
      // Runs in the browser before each page's own scripts
      await context.addInitScript(() => {
        document.addEventListener("securitypolicyviolation", (event) => {
          console.error(`CSP violation: ${event.violatedDirective}`);
        });
      });
      context.on("page", (page) => {
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("console", (message) => {
          if (message.type() === "error") errors.push(message.text());
        });
      });
      // The test runs here; afterwards nothing may have been reported
      await use(errors);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** A name no other test uses. */
const unique = (prefix: string) => prefix + randomBytes(4).toString("hex");

/**
 * Registers a new user through the form; leaves the page on home, logged in.
 *
 * @param page - Browser page
 * @returns The username
 */
export async function register(page: Page) {
  const username = unique("user");
  await page.goto("/users/register");
  await page.locator("[name=name]").fill(username);
  await page.locator("[name=email]").fill(`${username}@example.com`);
  await page.locator("[name=username]").fill(username);
  await page.locator("[name=password]").fill("pw");
  await page.locator("[name=password2]").fill("pw");
  await page.getByRole("button", { name: "Submit" }).click();
  await page.waitForURL("/"); // also waits for main.js to have run
  return username;
}

/**
 * Writes an article; the page must be logged in.
 *
 * @param page - Browser page
 * @returns The article's title
 */
export async function addArticle(page: Page) {
  const title = unique("title");
  await page.getByRole("link", { name: "Add Article" }).click();
  await page.locator("[name=title]").fill(title);
  await page.locator("textarea[name=body]").fill("original");
  await page.getByRole("button", { name: "Submit" }).click();
  await page.waitForURL("/"); // also waits for main.js to have run
  return title;
}

/**
 * Opens an article from the list.
 *
 * @param page - Browser page showing the home page
 * @param title - Article to open
 */
export async function openArticle(page: Page, title: string) {
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.waitForLoadState(); // the Delete button needs main.js
}
